import type { JSX } from "react";
import { env } from "../../env";
import { fetchCostPools } from "../../lib/api/cost-pools";
import { getLocale } from "../../locales/server";
import { InvoiceGeneratorForm } from "./lazy-form";

export async function InvoiceGenerator(): Promise<JSX.Element> {
  const locale = await getLocale();
  const costPools = await fetchCostPools({ locale });

  if (!costPools || costPools.length === 0) {
    // eslint-disable-next-line no-console -- an empty list means nobody can pick a toimikunta
    console.warn("No cost pools found, rendering the invoice form without one");
  }

  const sha = env.GIT_COMMIT_SHA;
  return (
    <InvoiceGeneratorForm
      costPools={costPools ?? []}
      build={sha && /^[a-f0-9]{7,40}$/.test(sha) ? sha.slice(0, 8) : "unknown"}
    />
  );
}
