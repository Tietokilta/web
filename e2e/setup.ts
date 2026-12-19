import { spawn, type ChildProcess } from "node:child_process";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { createServer } from "node:net";
import path from "node:path";
import { BlobServiceClient } from "@azure/storage-blob";
import { expect } from "@playwright/test";
import sharp from "sharp";
import type { GenericContainer, StartedTestContainer } from "testcontainers";
import {
  AZURITE_ACCOUNT,
  AZURITE_KEY,
  azuriteContainer,
  mongoContainer,
  seedDirectory,
} from "./containers";
import { admin, unlinkedEditor } from "./fixtures";
import { startFakeIlmomasiina } from "./ilmomasiina";
import { startFakeOidc } from "./oidc";
import { startFakePakuvaraus } from "./pakuvaraus";

const AZURITE_CONNECTION_STRING = [
  "DefaultEndpointsProtocol=http",
  `AccountName=${AZURITE_ACCOUNT}`,
  `AccountKey=${AZURITE_KEY}`,
  `BlobEndpoint=http://azurite:10000/${AZURITE_ACCOUNT}`,
].join(";");

const repoRoot = path.resolve(import.meta.dirname, "..");

async function stopContainers(containers: StartedTestContainer[]) {
  await Promise.all(containers.map((container) => container.stop()));
}

async function mapConcurrent<T>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
) {
  let index = 0;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (index < items.length) {
        const current = index++;
        await fn(items[current]);
      }
    }),
  );
}

export default async function setup() {
  return setupWeb();
}

export async function setupWeb(ilmoUrl?: string) {
  // Phase timings, to see where CI spends its setup time
  const startedAt = performance.now();
  const mark = (phase: string) =>
    console.log(
      `e2e setup: ${phase} after ${((performance.now() - startedAt) / 1000).toFixed(1)}s`,
    );
  const containers: StartedTestContainer[] = [];
  let server: ChildProcess | undefined;
  let ilmomasiina: Server | undefined;
  let pakuvaraus: Server | undefined;
  let oidc: Awaited<ReturnType<typeof startFakeOidc>> | undefined;
  let rekisteri: Awaited<ReturnType<typeof startFakeOidc>> | undefined;
  let webLogs = "";

  async function cleanup() {
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill("SIGTERM");
      const timeout = setTimeout(() => server?.kill("SIGKILL"), 5000);
      try {
        await exited;
      } finally {
        clearTimeout(timeout);
      }
    }
    try {
      await mkdir(path.join(import.meta.dirname, "test-results"), {
        recursive: true,
      });
      if (
        [oidc, rekisteri].some(
          (provider) =>
            provider &&
            [...provider.credentials].some((value) => webLogs.includes(value)),
        )
      ) {
        throw new Error(
          "An OIDC credential appeared in the production server log",
        );
      }
      await writeFile(
        path.join(import.meta.dirname, "test-results/web.log"),
        webLogs,
      );
    } finally {
      ilmomasiina?.close();
      pakuvaraus?.close();
      oidc?.server.close();
      rekisteri?.server.close();
      await stopContainers(containers);
    }
  }

  try {
    const startContainer = async (container: GenericContainer) => {
      const started = await container.start();
      containers.push(started);
      return started;
    };

    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#8844cc"/></svg>',
    );

    const [
      mongoResult,
      azuriteResult,
      fakeIlmomasiinaResult,
      fakePakuvarausResult,
      imagesResult,
    ] = await Promise.allSettled([
      startContainer(mongoContainer()),
      startContainer(azuriteContainer()),
      startFakeIlmomasiina(),
      startFakePakuvaraus(),
      Promise.all([
        sharp(svg).jpeg().toBuffer(),
        sharp(svg).png().toBuffer(),
        sharp(svg).webp().toBuffer(),
      ]).then(([jpeg, png, webp]): Record<string, Buffer> => ({
        "image/svg+xml": svg,
        "image/jpeg": jpeg,
        "image/png": png,
        "image/webp": webp,
      })),
    ]);

    mark("containers and fakes started");
    if (fakeIlmomasiinaResult.status === "fulfilled") {
      ilmomasiina = fakeIlmomasiinaResult.value.server;
    }
    if (fakePakuvarausResult.status === "fulfilled") {
      pakuvaraus = fakePakuvarausResult.value.server;
    }

    for (const settled of [
      mongoResult,
      azuriteResult,
      fakeIlmomasiinaResult,
      fakePakuvarausResult,
      imagesResult,
    ]) {
      if (settled.status === "rejected") throw settled.reason;
    }

    const mongo = (mongoResult as PromiseFulfilledResult<StartedTestContainer>)
      .value;
    const azurite = (
      azuriteResult as PromiseFulfilledResult<StartedTestContainer>
    ).value;
    const fakeIlmomasiina = (
      fakeIlmomasiinaResult as PromiseFulfilledResult<
        Awaited<ReturnType<typeof startFakeIlmomasiina>>
      >
    ).value;
    const fakePakuvaraus = (
      fakePakuvarausResult as PromiseFulfilledResult<
        Awaited<ReturnType<typeof startFakePakuvaraus>>
      >
    ).value;
    const images = (
      imagesResult as PromiseFulfilledResult<Record<string, Buffer>>
    ).value;

    const blobEndpoint = `http://${azurite.getHost()}:${azurite.getMappedPort(10000)}`;

    const payloadSecret = randomUUID();
    const seedMongo = async () => {
      const seedFiles = (await readdir(seedDirectory))
        .filter((filename) => filename.endsWith(".json"))
        .sort();
      await mapConcurrent(seedFiles, 8, async (filename) => {
        const result = await mongo.exec([
          "mongoimport",
          "--quiet",
          "--db",
          "payload",
          "--collection",
          filename.slice(0, -".json".length),
          "--file",
          `/seed/${filename}`,
          "--jsonArray",
        ]);
        expect(result.exitCode, result.stderr).toBe(0);
      });

      // Match Payload's legacy API-key lookup so re-enabling it breaks the test.
      process.env.E2E_API_KEY = randomUUID();
      process.env.E2E_RESET_TOKEN = randomUUID();
      const secret = createHash("sha256")
        .update(payloadSecret)
        .digest("hex")
        .slice(0, 32);
      const apiKeyIndex = createHmac("sha256", secret)
        .update(process.env.E2E_API_KEY)
        .digest("hex");
      const result = await mongo.exec([
        "mongosh",
        "payload",
        "--quiet",
        "--eval",
        [
          'db.media.updateMany({}, { $set: { prefix: "media" } });',
          'db.documents.updateMany({}, { $set: { prefix: "documents" } });',
          `db.users.insertOne({
            _id: ObjectId("${unlinkedEditor.id}"),
            email: "${unlinkedEditor.email}",
            enableAPIKey: true,
            apiKeyIndex: "${apiKeyIndex}",
            resetPasswordToken: "${process.env.E2E_RESET_TOKEN}",
            resetPasswordExpiration: new Date(Date.now() + 3600000),
          });`,
        ].join("\n"),
      ]);
      expect(result.exitCode, result.stderr).toBe(0);
    };

    const seedAzurite = async () => {
      // Keep seed filenames and MIME types, but use local fixtures instead of
      // downloading production uploads. Requests still go through Azure + Payload.
      const blobService = BlobServiceClient.fromConnectionString(
        AZURITE_CONNECTION_STRING.replace("http://azurite:10000", blobEndpoint),
      );
      const storage = blobService.getContainerClient("ci-e2e");
      await storage.create();
      const media = JSON.parse(
        await readFile(path.join(seedDirectory, "media.json"), "utf8"),
      ) as { filename: string; mimeType: string }[];
      const imageMedia = media.filter((item) =>
        item.mimeType.startsWith("image/"),
      );
      await mapConcurrent(imageMedia, 32, async (item) => {
        const bytes = images[item.mimeType];
        if (!bytes) throw new Error(`Missing e2e fixture for ${item.mimeType}`);
        await storage
          .getBlockBlobClient(`media/${item.filename}`)
          .uploadData(bytes, {
            blobHTTPHeaders: { blobContentType: item.mimeType },
          });
      });
    };

    const [, , port] = await Promise.all([
      seedMongo(),
      seedAzurite(),
      availablePort(),
    ]);
    mark("seeded");
    oidc = await startFakeOidc("google");
    rekisteri = await startFakeOidc("rekisteri");
    const environment = {
      NODE_ENV: "production",
      SKIP_ENV_VALIDATION: "false",
      SKIP_CACHE_WARMING: "true",
      GIT_COMMIT_SHA: process.env.GIT_COMMIT_SHA ?? "development",
      PORT: String(port),
      PAYLOAD_MONGO_CONNECTION_STRING: `mongodb://${mongo.getHost()}:${mongo.getMappedPort(27017)}/payload`,
      PAYLOAD_SECRET: payloadSecret,
      PAYLOAD_DEFAULT_USER_EMAIL: admin.email,
      PAYLOAD_DEFAULT_USER_PASSWORD: admin.password,
      PUBLIC_FRONTEND_URL: `http://127.0.0.1:${port}`,
      GOOGLE_OAUTH_ISSUER: oidc.issuer,
      GOOGLE_OAUTH_CLIENT_ID: oidc.clientId,
      GOOGLE_OAUTH_CLIENT_SECRET: oidc.clientSecret,
      REKISTERI_OIDC_ISSUER: rekisteri.issuer,
      REKISTERI_OIDC_CLIENT_ID: rekisteri.clientId,
      REKISTERI_OIDC_CLIENT_SECRET: rekisteri.clientSecret,
      AZURE_STORAGE_CONNECTION_STRING: AZURITE_CONNECTION_STRING.replace(
        "http://azurite:10000",
        blobEndpoint,
      ),
      AZURE_STORAGE_CONTAINER_NAME: "ci-e2e",
      AZURE_STORAGE_ACCOUNT_BASEURL: `${blobEndpoint}/ci/ci-e2e`,
      AZURE_STORAGE_ALLOW_CONTAINER_CREATE: "true",
      NEXT_PUBLIC_ILMOMASIINA_URL: ilmoUrl ?? fakeIlmomasiina.url,
      PAKUVARAUS_URL: fakePakuvaraus.url,
    };

    const webDirectory = path.join(repoRoot, "apps/web");
    server = spawn(
      process.execPath,
      [
        path.join(webDirectory, "node_modules/next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        cwd: webDirectory,
        env: { ...process.env, ...environment },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    server.stdout?.on("data", (chunk) => {
      webLogs += chunk.toString();
    });
    server.stderr?.on("data", (chunk) => {
      webLogs += chunk.toString();
    });
    let startupError: Error | undefined;
    server.on("error", (error) => {
      startupError = error;
    });
    const url = `http://127.0.0.1:${port}`;
    await expect
      .poll(
        async () => {
          if (startupError) throw startupError;
          if (server?.exitCode !== null || server.signalCode !== null)
            throw new Error(`Next.js exited during startup: ${webLogs}`);
          return fetch(`${url}/next_api/health`, {
            signal: AbortSignal.timeout(5000),
          })
            .then((response) => response.status)
            .catch(() => 0);
        },
        {
          timeout: 120_000,
          message: "Next.js production server should become healthy",
        },
      )
      .toBe(200);
    process.env.E2E_BASE_URL = url;
    mark("Next.js healthy");
    // Payload rewrites the user's session list on every sign-in, so concurrent
    // sign-ins can drop each other's sessions. This one exists before any test runs.
    const login = await fetch(`${url}/api/users/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(admin),
    });
    if (!login.ok)
      throw new Error(`Admin sign-in failed: ${await login.text()}`);
    process.env.E2E_ADMIN_TOKEN = (
      (await login.json()) as { token: string }
    ).token;

    // Give the unflagged account a known valid password without duplicating
    // Payload's password hashing or enabling local login.
    const seeded = await mongo.exec([
      "mongosh",
      "payload",
      "--quiet",
      "--eval",
      `const { hash, salt } = db.users.findOne({ email: "${admin.email}" });
       db.users.updateOne({ _id: ObjectId("${unlinkedEditor.id}") }, { $set: { hash, salt } });
       // Mongoose builds indexes asynchronously after startup.
       const ready = () => db.users.getIndexes().some(i => i.key.rekisteriIdentityKey && i.unique && i.sparse);
       for (let i = 0; i < 100 && !ready(); i++) sleep(100);
       assert(ready(), "Missing sparse unique Rekisteri index");`,
    ]);
    expect(seeded.exitCode, seeded.stderr).toBe(0);

    // Show only an embed from another origin on the info screen. Editing a global
    // expires every cached page, so do it before cache.spec.ts starts.
    const infoScreen = await fetch(`${url}/api/globals/info-screen`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `JWT ${process.env.E2E_ADMIN_TOKEN}`,
      },
      body: JSON.stringify({
        showKanttiinit: false,
        showEvents: false,
        showHSL: false,
        additionalIframes: [
          {
            IframeUrl: `${fakeIlmomasiina.url}/e2e-embed`,
            IframeTitle: "E2E-upotus",
            enabled: true,
          },
        ],
      }),
    });
    if (!infoScreen.ok)
      throw new Error(`Info screen setup failed: ${await infoScreen.text()}`);
    mark("done");
    return cleanup;
  } catch (error) {
    if (webLogs) process.stderr.write(webLogs);
    await cleanup();
    throw error;
  }
}

async function availablePort(): Promise<number> {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string")
    throw new Error("Could not allocate a port");
  await new Promise<void>((resolve, reject) =>
    listener.close((error) => (error ? reject(error) : resolve())),
  );
  return address.port;
}
