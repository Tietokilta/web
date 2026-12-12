import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { GenericContainer, Network, Wait } from "testcontainers";

// Update by hand when adopting a new Ilmomasiina release.
export const pinned =
  "3.0.0-alpha.14@sha256:5560eae28665f20911e64df8dff986b28f570a211efd184fe227917b11da6114";
const repository = "ghcr.io/tietokilta/ilmomasiina";

export async function deployedRelease() {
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

export async function startSignupBackend(
  stack: AsyncDisposableStack,
  release: string,
) {
  const image = `${repository}:${release}`;
  console.log("Testing", image);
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
        Wait.forLogMessage("database system is ready to accept connections", 2),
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
  return `http://${server.getHost()}:${server.getMappedPort(3000)}`;
}

// The PR and main runners keep these containers alive across build steps.
if (import.meta.main) {
  if (!process.env.GITHUB_OUTPUT)
    throw new Error("Missing GitHub Actions output file");
  const url = await startSignupBackend(new AsyncDisposableStack(), pinned);
  appendFileSync(process.env.GITHUB_OUTPUT, `ilmo_port=${new URL(url).port}\n`);
}
