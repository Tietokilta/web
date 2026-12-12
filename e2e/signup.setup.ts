import { randomUUID } from "node:crypto";
import { GenericContainer, Network, Wait } from "testcontainers";
import { setupWeb } from "./setup";

// Update by hand when adopting a new Ilmomasiina release.
const image =
  "ghcr.io/tietokilta/ilmomasiina:3.0.0-alpha.13@sha256:6a2a3cc94dffc13a790dbe3387d813f06483f57abfbdddacedc2be03c7db91ee";

export default async function setup() {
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
    process.env.E2E_ILMO_ADMIN = (await admin.json()).accessToken;
    process.env.E2E_ILMO_URL = url;
    stack.defer(await setupWeb(url));
    return () => stack.disposeAsync();
  } catch (error) {
    await stack.disposeAsync();
    throw error;
  }
}
