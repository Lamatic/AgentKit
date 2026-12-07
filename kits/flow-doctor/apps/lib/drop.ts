// Drag and drop: reads a dropped export folder into the same file list the folder picker gives,
// through the browser's File System Entry API. No imports, so the kit's offline tests can load
// this file directly with Node and pass a fake entry tree.

export const TEXT_FILE = /\.(ts|tsx|js|mjs|json|md|txt)$/i
export const MAX_FILE_BYTES = 2_000_000

/** The folder picker's filter: text files under the size cap, nothing from node_modules. */
export function keepFile(path: string, size: number): boolean {
  return TEXT_FILE.test(path) && size <= MAX_FILE_BYTES && !path.includes("node_modules/")
}

/** The parts of FileSystemEntry this reads (what DataTransferItem.webkitGetAsEntry returns). */
export interface DropEntry {
  isFile: boolean
  isDirectory: boolean
  name: string
  file?: (ok: (f: { name: string; size: number; text(): Promise<string> }) => void, err?: (e: unknown) => void) => void
  createReader?: () => { readEntries: (ok: (batch: DropEntry[]) => void, err?: (e: unknown) => void) => void }
}

export type DropResult =
  | { kind: "folder"; label: string; files: { path: string; content: string }[] }
  | { kind: "flow-file"; label: string; files: { path: string; content: string }[] }
  | { kind: "nothing"; message: string }

export const DROP_HINT = "Drop the folder Studio exported, or a single flow .ts file."

const readFile = (e: DropEntry) => new Promise<{ size: number; text(): Promise<string> }>((ok, err) => e.file!(ok, err))

// readEntries hands back children in batches; keep asking until a batch comes back empty.
async function children(e: DropEntry): Promise<DropEntry[]> {
  const reader = e.createReader!()
  const all: DropEntry[] = []
  for (;;) {
    const batch = await new Promise<DropEntry[]>((ok, err) => reader.readEntries(ok, err))
    if (!batch.length) return all
    all.push(...batch)
  }
}

async function walk(e: DropEntry, path: string, out: { path: string; content: string }[]): Promise<void> {
  if (e.isDirectory) {
    if (e.name === "node_modules") return // every file under it is filtered out anyway
    for (const c of await children(e)) await walk(c, `${path}/${c.name}`, out)
    return
  }
  const f = await readFile(e)
  if (keepFile(path, f.size)) out.push({ path, content: await f.text() })
}

/** Turn the dropped entries into a folder's files, one flow file, or a reason to try again. */
export async function readDrop(entries: DropEntry[]): Promise<DropResult> {
  if (entries.some((e) => e.isDirectory)) {
    const files: { path: string; content: string }[] = []
    for (const e of entries) await walk(e, e.name, files)
    return { kind: "folder", label: entries.length === 1 ? entries[0].name : `${entries.length} items`, files }
  }
  if (entries.length === 1 && /\.ts$/i.test(entries[0].name)) {
    const f = await readFile(entries[0])
    if (f.size <= MAX_FILE_BYTES) return { kind: "flow-file", label: entries[0].name, files: [{ path: entries[0].name, content: await f.text() }] }
  }
  return { kind: "nothing", message: DROP_HINT }
}
