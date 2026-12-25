import path from "node:path";
import { fileURLToPath } from "node:url";

// lamatic.config.ts lives one folder above the app.
const kitRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export default {
  agentRules: false,
  turbopack: { root: kitRoot },
  outputFileTracingRoot: kitRoot,
};
