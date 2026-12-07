"use client"

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react"
import { AlertCircle, ChevronDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ReportSummary } from "@/components/report-summary"
import { FixList } from "@/components/fix-list/fix-list"
import { LogoMark } from "@/components/logo-mark"
import { runFlowDoctor } from "@/actions/orchestrate"
import { buildEnvelope, listFlows, normalizePaths, type KitFile } from "@/lib/envelope"
import { BROKEN_EXAMPLE, EXAMPLE_TESTS, FIXED_EXAMPLE } from "@/lib/examples"
import { cn } from "@/lib/utils"
import { plural, runBlocker } from "@/lib/format"
import { MAX_FILE_BYTES, readDrop, TEXT_FILE, type DropEntry } from "@/lib/drop"
import type { AuditEnvelope, DoctorReport } from "@/lib/types"

type Mode = "upload" | "paste"


export default function FlowDoctorPage() {
  const [mode, setMode] = useState<Mode>("upload")
  // Tests live under "Advanced", closed by default, so the panel shows only the flow inputs.
  const [advanced, setAdvanced] = useState(false)
  const [files, setFiles] = useState<KitFile[]>([])
  const [folderLabel, setFolderLabel] = useState("")
  const [flowPath, setFlowPath] = useState("")
  const [pasted, setPasted] = useState("")
  const [flowId, setFlowId] = useState("")
  const [testsText, setTestsText] = useState("")
  const [editTests, setEditTests] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [result, setResult] = useState<DoctorReport | null>(null)
  const [runError, setRunError] = useState("")

  const flows = useMemo(() => listFlows(files), [files])
  const hasTests = testsText.trim().length > 0
  const hasFlow = mode === "upload" ? Boolean(flowPath) : pasted.trim().length > 0
  const blocker = runBlocker({ hasFlow, flowId, testsText })
  const testsSummary = useMemo(() => {
    try {
      const t = JSON.parse(testsText)
      if (!Array.isArray(t) || !t.length) return ""
      const checks = t.reduce((n, c) => n + (Array.isArray(c?.expect) ? c.expect.length : 0), 0)
      return `${plural(t.length, "test")} · ${plural(checks, "check")}`
    } catch {
      return ""
    }
  }, [testsText])
  const runsTests = hasTests && flowId.trim().length > 0
  const exampleTests = JSON.stringify(EXAMPLE_TESTS, null, 2)

  // Any change to what would be checked makes the shown result stale, so drop it.
  const clearResult = () => {
    setResult(null)
    setRunError("")
  }

  const applyFiles = (next: KitFile[], label: string) => {
    const normalized = normalizePaths(next)
    const found = listFlows(normalized)
    clearResult()
    setFiles(normalized)
    setFolderLabel(label)
    setFlowPath(found[0] ?? "")
    setRunError(found.length ? "" : "No flows/*.ts file in that folder. Choose the folder Studio exported.")
  }

  const onFolder = async (e: ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? [])
    const picked = list.filter((f) => TEXT_FILE.test(f.name) && f.size <= MAX_FILE_BYTES && !f.webkitRelativePath.includes("node_modules/"))
    const read = await Promise.all(picked.map(async (f) => ({ path: f.webkitRelativePath || f.name, content: await f.text() })))
    if (testsText === exampleTests) setTestsText("")
    applyFiles(read, list[0]?.webkitRelativePath.split("/")[0] ?? "")
  }

  // Drag and drop onto the Flow panel: a folder loads as if picked, a single .ts flow goes to Paste.
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)
  const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files")
  const onDragEnter = (e: DragEvent) => {
    if (!carriesFiles(e) || isLoading) return
    e.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }
  const onDragOver = (e: DragEvent) => {
    if (!carriesFiles(e) || isLoading) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "copy"
  }
  const onDragLeave = (e: DragEvent) => {
    if (!carriesFiles(e)) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }
  const onDrop = async (e: DragEvent) => {
    if (!carriesFiles(e)) return
    e.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (isLoading) return
    // Entries must be taken during the event; the list is gone after the first await.
    const entries = Array.from(e.dataTransfer.items)
      .map((item) => item.webkitGetAsEntry?.())
      .filter(Boolean) as unknown as DropEntry[]
    const dropped = await readDrop(entries)
    if (dropped.kind === "folder") {
      if (testsText === exampleTests) setTestsText("")
      setMode("upload")
      applyFiles(dropped.files, dropped.label)
    } else if (dropped.kind === "flow-file") {
      clearResult()
      setMode("paste")
      setPasted(dropped.files[0].content)
    } else {
      clearResult()
      setRunError(dropped.message)
    }
  }

  const loadExample = (variant: "broken" | "fixed") => {
    setMode("upload")
    applyFiles(variant === "broken" ? BROKEN_EXAMPLE : FIXED_EXAMPLE, `${variant} example`)
    setTestsText(exampleTests)
    setEditTests(false)
  }

  // /app?example=broken (the landing buttons): load the broken example, then run it once.
  const autoRun = useRef(false)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("example") === "broken") {
      autoRun.current = true
      loadExample("broken")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (autoRun.current && hasFlow) {
      autoRun.current = false
      onRun()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFlow])

  const onRun = async () => {
    clearResult()
    let envelope: AuditEnvelope | null = null
    let tests: unknown = null
    try {
      if (hasFlow) envelope = mode === "upload" ? buildEnvelope(files, flowPath) : { flow: pasted, resources: {}, files: null }
      if (runsTests) tests = JSON.parse(testsText)
      if (!hasFlow && Array.isArray(tests) && tests.length === 0) throw new Error("Add at least one test case.")
    } catch (e) {
      setRunError(e instanceof SyntaxError ? `Tests aren't valid JSON: ${e.message}` : e instanceof Error ? e.message : String(e))
      return
    }
    setIsLoading(true)
    try {
      const res = await runFlowDoctor(envelope, flowId, tests)
      if (res.success && res.data) {
        setResult(hasTests && !flowId.trim() ? { ...res.data, testsSkipped: true } : res.data)
      } else setRunError(res.error || "Flow Doctor run failed.")
    } catch (e) {
      setRunError(e instanceof Error ? e.message : "Flow Doctor run failed.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="relative overflow-hidden bg-background text-foreground">
      <h1 className="sr-only">Flow Doctor</h1>
      <main className="relative mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[400px_1fr]">
        {/* Input */}
        <section className="lg:sticky lg:top-24 lg:self-start">
          <div
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            className={cn("rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow", dragging && "ring-2 ring-brand/40")}
          >
            <h2 className="text-sm font-semibold">Flow</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Export your flow from Studio (⋮ → Export), then upload or drop the folder.</p>

            <div className="mt-4 space-y-5">
              <div className="grid grid-cols-2 gap-2" role="tablist">
                {(["upload", "paste"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => {
                      if (m !== mode) clearResult()
                      setMode(m)
                    }}
                    disabled={isLoading}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
                      mode === m ? "border-brand/40 bg-brand-soft text-foreground" : "border-border bg-card text-muted-foreground",
                    )}
                  >
                    {m === "upload" ? "Upload exported folder" : "Paste flow file"}
                  </button>
                ))}
              </div>

              {mode === "upload" ? (
                <div className="space-y-2">
                  <label
                    htmlFor="folder"
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm hover:text-foreground",
                      dragging ? "border-brand bg-brand-soft text-foreground" : "border-border bg-field text-muted-foreground",
                    )}
                  >
                    {dragging ? "Drop the folder here" : folderLabel ? `${folderLabel} · ${plural(files.length, "file")}` : "Choose folder…"}
                  </label>
                  <input
                    id="folder"
                    type="file"
                    multiple
                    className="sr-only"
                    onChange={onFolder}
                    disabled={isLoading}
                    {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                  />
                  {flows.length > 1 && (
                    <div className="space-y-1">
                      <Label htmlFor="flow-pick" className="text-xs uppercase tracking-wide text-muted-foreground">
                        Flow to check
                      </Label>
                      <select
                        id="flow-pick"
                        value={flowPath}
                        onChange={(e) => {
                          clearResult()
                          setFlowPath(e.target.value)
                        }}
                        disabled={isLoading}
                        className="w-full rounded-md border border-border bg-field px-3 py-2 text-sm"
                      >
                        {flows.map((f) => (
                          <option key={f} value={f}>
                            {f.replace(/^flows\//, "")}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {flows.length === 1 && <p className="text-xs text-muted-foreground">Checking {flowPath}</p>}
                </div>
              ) : (
                <div className="space-y-1">
                  <Textarea
                    aria-label="Exported flow file"
                    placeholder="export const nodes = [ … ]"
                    className="min-h-[140px] max-h-[260px] resize-y overflow-y-auto font-mono text-xs [field-sizing:fixed] bg-field"
                    value={pasted}
                    onChange={(e) => {
                      clearResult()
                      setPasted(e.target.value)
                    }}
                    disabled={isLoading}
                  />
                  <p className="text-xs text-muted-foreground">Prompts in separate files and the missing-file check need the folder upload.</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => loadExample("broken")} disabled={isLoading} className="gap-1.5 border-border bg-card text-xs text-muted-foreground hover:text-foreground">
                  Load broken example
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => loadExample("fixed")} disabled={isLoading} className="gap-1.5 border-border bg-card text-xs text-muted-foreground hover:text-foreground">
                  Load fixed example
                </Button>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setAdvanced((v) => !v)}
                  aria-expanded={advanced}
                  aria-controls="advanced-tests"
                  className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Advanced
                  {!advanced && (testsSummary || flowId.trim()) && (
                    <span className="rounded-full bg-muted px-2 py-0.5 font-normal">{testsSummary || "flow ID set"}</span>
                  )}
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", advanced && "rotate-180")} />
                </button>
              </div>

              {/* Tests */}
              {advanced && (
              <div id="advanced-tests" className="space-y-2 border-t border-border pt-4">
                <h2 className="text-sm font-semibold">Tests <span className="font-normal text-muted-foreground">(optional)</span></h2>
                <div className="space-y-1">
                  <Label htmlFor="flow-id" className="text-xs uppercase tracking-wide text-muted-foreground">
                    Deployed flow ID
                  </Label>
                  <Input id="flow-id" autoComplete="off" placeholder="180e22fa-…" className="bg-field font-mono text-xs" value={flowId} onChange={(e) => { clearResult(); setFlowId(e.target.value) }} disabled={isLoading} />
                </div>
                {testsSummary && !editTests ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-field px-3 py-2.5 text-sm">
                    <span className="font-mono text-xs">{testsSummary}</span>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditTests(true)} disabled={isLoading} className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground">
                      Edit
                    </Button>
                  </div>
                ) : (
                  <Textarea
                    aria-label="Test cases (JSON)"
                    placeholder='[{ "input": { … }, "expect": [{ "path": "answer", "match": "contains", "value": "…" }] }]'
                    className="h-[112px] min-h-[96px] max-h-[220px] resize-y overflow-y-auto font-mono text-xs [field-sizing:fixed] bg-field"
                    value={testsText}
                    onChange={(e) => {
                      clearResult()
                      setTestsText(e.target.value)
                    }}
                    disabled={isLoading}
                    autoFocus={editTests}
                  />
                )}
                {hasFlow && hasTests && !flowId.trim() && <p className="text-xs text-muted-foreground">Tests run once you add the ID of the deployed flow.</p>}
              </div>
              )}

              {runError && (
                <p className="flex items-start gap-1.5 rounded-lg border border-fail/40 bg-fail-soft p-3 text-xs text-fail">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {runError}
                </p>
              )}

              <Button
                type="button"
                onClick={onRun}
                disabled={isLoading || Boolean(blocker)}
                className="w-full gap-2 bg-primary font-semibold text-primary-foreground hover:bg-primary/90 disabled:bg-btn-off disabled:text-btn-off-ink disabled:opacity-100"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking…
                  </>
                ) : (
                  <>
                    Run checks
                  </>
                )}
              </Button>
              {blocker && !isLoading && <p className="text-center text-xs text-muted-foreground">{blocker}</p>}
            </div>
          </div>
        </section>

        {/* Results */}
        <section className="space-y-4">
          {result ? (
            <>
              <ReportSummary report={result} />
              <FixList tests={result.tests} findings={result.audit?.findings ?? []} targetFlowId={result.targetFlowId} />
            </>
          ) : (
            <div className="flex min-h-[460px] items-center justify-center rounded-2xl border border-dashed border-border bg-card/60">
              <div className="max-w-sm px-6 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center">
                  {isLoading ? <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" /> : <LogoMark size={48} />}
                </div>
                <p className="font-medium">{isLoading ? "Checking…" : "No checks yet"}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {isLoading ? (
                    !hasFlow
                      ? "Running each test through Lamatic — tests run one at a time."
                      : runsTests
                        ? "Auditing the flow, then running each test through Lamatic — tests run one at a time."
                        : "Auditing the flow…"
                  ) : (
                    <>
                      Upload an exported flow folder — or click <span className="font-medium text-foreground">Load broken example</span> to watch one fail.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
