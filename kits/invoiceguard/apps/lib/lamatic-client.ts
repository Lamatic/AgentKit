import { Lamatic } from "lamatic";

let client: Lamatic | null = null;

export function getLamaticClient(): Lamatic {
  if (!client) {
    const { LAMATIC_API_URL, LAMATIC_PROJECT_ID, LAMATIC_API_KEY } = process.env;
    if (!LAMATIC_API_URL || !LAMATIC_PROJECT_ID || !LAMATIC_API_KEY) {
      throw new Error("Lamatic credentials are missing. Add them to .env.local (see .env.example).");
    }
    client = new Lamatic({ endpoint: LAMATIC_API_URL, projectId: LAMATIC_PROJECT_ID, apiKey: LAMATIC_API_KEY });
  }
  return client;
}

/** With no Lamatic keys the app runs in demo mode and shows saved results for the two sample cases. */
export function isLamaticConfigured(): boolean {
  return Boolean(
    process.env.LAMATIC_API_URL &&
      process.env.LAMATIC_PROJECT_ID &&
      process.env.LAMATIC_API_KEY &&
      process.env.INVOICE_AUDIT_FLOW_ID
  );
}
