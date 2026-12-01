// Turns an uploaded export folder into what the audit flow needs: one flow's text, the prompt /
// script / config files it references, and the folder's file list. No imports, so the kit's offline
// tests can load this file directly with Node.

export interface KitFile {
  path: string
  content: string
}

const RESOURCE_DIRS = ["prompts", "scripts", "model-configs", "triggers", "memory", "tools"]
const RESOURCE_RE = /@(prompts|scripts|model-configs|triggers|memory|tools)\/[^\s"'`),\]]+/g

/** Normalizes separators and drops the folder name the browser prepends (e.g. "my-kit/flows/a.ts"). */
export function normalizePaths(files: KitFile[]): KitFile[] {
  const clean = files.map((f) => ({ ...f, path: f.path.replace(/\\/g, "/").replace(/^\.?\//, "") }))
  const tops = new Set(clean.map((f) => f.path.split("/")[0]))
  const hasKitRoot = clean.some((f) => f.path.startsWith("flows/"))
  if (!hasKitRoot && tops.size === 1 && clean.every((f) => f.path.includes("/"))) {
    return clean.map((f) => ({ ...f, path: f.path.slice(f.path.indexOf("/") + 1) }))
  }
  return clean
}

/** Flow files in an export folder. */
export function listFlows(files: KitFile[]): string[] {
  return files
    .map((f) => f.path)
    .filter((p) => /^flows\/[^/]+\.ts$/.test(p))
    .sort()
}

/** Builds the audit envelope for one flow; only the resources that flow references are included. */
export function buildEnvelope(files: KitFile[], flowPath: string) {
  const flow = files.find((f) => f.path === flowPath)
  if (!flow) throw new Error(`No file ${flowPath} in the upload`)
  const referenced = new Set((flow.content.match(RESOURCE_RE) || []).map((r) => r.slice(1)))
  const resources: Record<string, string> = {}
  for (const f of files) {
    if (RESOURCE_DIRS.includes(f.path.split("/")[0]) && referenced.has(f.path)) resources["@" + f.path] = f.content
  }
  return {
    flow: flow.content,
    resources,
    files: files.map((f) => f.path).filter((p) => !p.startsWith("apps/") && !p.includes("node_modules/")),
  }
}
