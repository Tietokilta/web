import path from "node:path";
import { GenericContainer, Wait } from "testcontainers";

// Renovate keeps these current, and moves them together with docker-compose.yml
// and docker-compose.azure.yml
// renovate: datasource=docker
const MONGO_IMAGE =
  "mongo:7@sha256:41e8195b2791692695e1dc9bd21cd51d0a3af05fff8ace9304a5c1acf94f1ae1";
// renovate: datasource=docker
const AZURITE_IMAGE =
  "mcr.microsoft.com/azure-storage/azurite:3.35.0@sha256:647c63a91102a9d8e8000aab803436e1fc85fbb285e7ce830a82ee5d6661cf37";

// renovate: datasource=docker
const GENERATOR =
  "ghcr.io/tietokilta/laskugeneraattori:latest@sha256:7fb8837b411222a1ef5b186c58d07177fd3567ae214f3a2ea7fa47c14e96dc41";

export const invoiceContainer = () =>
  new GenericContainer(GENERATOR)
    .withEnvironment({
      MAILGUN_DISABLE: "true",
      // Exercise the receipt matrix without hitting the five-request burst limit.
      RATE_LIMIT_BURST_SIZE: "20",
      BIND_ADDR: "0.0.0.0",
      CMS_URL: "http://127.0.0.1:1",
    })
    // With email disabled the generator writes the resulting PDF here.
    .withTmpFs({ "/tmp": "rw" })
    .withExposedPorts(3000)
    .withWaitStrategy(Wait.forHttp("/health", 3000));

export const AZURITE_ACCOUNT = "ci";
export const AZURITE_KEY = "Y2ktc21va2UtdGVzdC1rZXk=";

export const seedDirectory = path.resolve(
  import.meta.dirname,
  "../data/gen/db",
);

// CI starts these while the app builds (see the entry point below), and setup.ts
// then reuses them. Local runs always get fresh containers.
function reuseInCI(container: GenericContainer) {
  return process.env.CI ? container.withReuse() : container;
}

export const mongoContainer = () =>
  reuseInCI(
    new GenericContainer(MONGO_IMAGE)
      .withBindMounts([{ source: seedDirectory, target: "/seed", mode: "ro" }])
      .withExposedPorts(27017)
      .withWaitStrategy(
        Wait.forAll([
          Wait.forLogMessage("Waiting for connections"),
          Wait.forListeningPorts(),
        ]),
      )
      .withStartupTimeout(60_000),
  );

export const azuriteContainer = () =>
  reuseInCI(
    new GenericContainer(AZURITE_IMAGE)
      .withEnvironment({
        AZURITE_ACCOUNTS: `${AZURITE_ACCOUNT}:${AZURITE_KEY}`,
      })
      // The Azure SDK can advertise a newer API version than the emulator.
      .withCommand([
        "azurite-blob",
        "--blobHost",
        "0.0.0.0",
        "--skipApiVersionCheck",
      ])
      .withExposedPorts(10000)
      .withWaitStrategy(
        Wait.forAll([
          Wait.forLogMessage("Azurite Blob service successfully listens"),
          Wait.forListeningPorts(),
        ]),
      )
      .withStartupTimeout(60_000),
  );

// `node containers.ts` starts both and leaves them running for setup.ts
if (import.meta.main) {
  await Promise.all([mongoContainer().start(), azuriteContainer().start()]);
}
