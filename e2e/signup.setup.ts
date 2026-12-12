import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { GenericContainer, Network, Wait } from "testcontainers";
import { setupWeb } from "./setup";

// Update by hand when adopting a new Ilmomasiina release.
const pinned =
  "3.0.0-alpha.14@sha256:5560eae28665f20911e64df8dff986b28f570a211efd184fe227917b11da6114";
const repository = "ghcr.io/tietokilta/ilmomasiina";

async function deployedRelease() {
  const response = await fetch("https://ilmo.tietokilta.fi/api/events", {
    method: "HEAD",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  const version = response.headers.get("x-ilmomasiina-version");
  if (
    !response.ok ||
    !version ||
    !/^v\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/.test(version)
  )
    throw new Error("Cannot identify the deployed Ilmomasiina release");

  const tag = version.slice(1);
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, `version=${tag}\n`);
  const digest = execFileSync(
    "docker",
    [
      "buildx",
      "imagetools",
      "inspect",
      `${repository}:${tag}`,
      "--format",
      "{{.Manifest.Digest}}",
    ],
    { encoding: "utf8", timeout: 30_000 },
  ).trim();
  if (!/^sha256:[a-f0-9]{64}$/.test(digest))
    throw new Error(`Cannot resolve Ilmomasiina ${tag} to a digest`);
  return `${tag}@${digest}`;
}

export default async function setup() {
  const release =
    process.env.ILMO_CHANNEL === "deployed" ? await deployedRelease() : pinned;
  const image = `${repository}:${release}`;
  console.log("Testing", image);
  const stack = new AsyncDisposableStack();
  try {
    const network = stack.use(await new Network().start());
    const password = randomUUID();
    stack.use(
      await new GenericContainer(
        "postgres:17-alpine@sha256:69bacad2d537e24ac7f3e54cf875c3f0c2e8a985a40db3f63d27ab777748cd67",
      )
        .withNetwork(network)
        .withNetworkAliases("postgres")
        .withEnvironment({ POSTGRES_PASSWORD: password })
        .withWaitStrategy(
          Wait.forLogMessage(
            "database system is ready to accept connections",
            2,
          ),
        )
        .start(),
    );
    const server = stack.use(
      await new GenericContainer(image)
        .withNetwork(network)
        .withExposedPorts(3000)
        .withEnvironment({
          NODE_ENV: "test",
          BASE_URL: "http://localhost:3000/",
          HOST: "0.0.0.0",
          DB_HOST: "postgres",
          DB_USER: "postgres",
          DB_DATABASE: "postgres",
          DB_PASSWORD: password,
          NEW_EDIT_TOKEN_SECRET: randomUUID(),
          FEATHERS_AUTH_SECRET: randomUUID(),
          MAIL_FROM: "test@example.invalid",
          BRANDING_MAIL_FOOTER_TEXT: "Test",
          BRANDING_MAIL_FOOTER_LINK: "http://localhost/",
          ALLOW_ORIGIN: "*",
        })
        // An empty database asks for the first admin before listing events.
        .withWaitStrategy(Wait.forHttp("/api/events", 3000).forStatusCode(418))
        .start(),
    );
    const url = `http://${server.getHost()}:${server.getMappedPort(3000)}`;
    const admin = await fetch(url + "/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "admin@example.com",
        password: randomUUID(),
      }),
    });
    if (!admin.ok)
      throw new Error("Ilmomasiina bootstrap failed: " + admin.status);
    if (
      admin.headers.get("x-ilmomasiina-version") !==
      "v" + release.split("@")[0]
    )
      throw new Error(`Unexpected Ilmomasiina version for ${image}`);
    process.env.E2E_ILMO_ADMIN = (await admin.json()).accessToken;
    process.env.E2E_ILMO_URL = url;
    stack.defer(await setupWeb(url));
    return () => stack.disposeAsync();
  } catch (error) {
    await stack.disposeAsync();
    throw error;
  }
}
