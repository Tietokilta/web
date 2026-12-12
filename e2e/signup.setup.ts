import { randomUUID } from "node:crypto";
import { setupWeb } from "./setup";
import { deployedRelease, pinned, startSignupBackend } from "./signup.backend";

export default async function setup() {
  const release =
    process.env.ILMO_CHANNEL === "deployed" ? await deployedRelease() : pinned;
  const stack = new AsyncDisposableStack();
  try {
    const port = process.env.E2E_ILMO_PORT;
    const url = port
      ? `http://127.0.0.1:${Number(port)}`
      : await startSignupBackend(stack, release);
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
      throw new Error(`Unexpected Ilmomasiina version for ${release}`);
    process.env.E2E_ILMO_ADMIN = (await admin.json()).accessToken;
    process.env.E2E_ILMO_URL = url;
    stack.defer(await setupWeb(url));
    return () => stack.disposeAsync();
  } catch (error) {
    await stack.disposeAsync();
    throw error;
  }
}
