"use client"

import { useMemo, useState, type ChangeEvent } from "react"
import { AlertCircle, FolderOpen, Loader2, Play, Sparkles, Stethoscope } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ReportSummary } from "@/components/report-summary"
import { FindingsList } from "@/components/findings-list"
import { TestResults } from "@/components/test-results"
import { runFlowDoctor } from "@/actions/orchestrate"
import { buildEnvelope, listFlows, normalizePaths, type KitFile } from "@/lib/envelope"
import { BROKEN_EXAMPLE, EXAMPLE_TESTS, FIXED_EXAMPLE } from "@/lib/examples"
import { cn } from "@/lib/utils"
import { plural, runBlocker } from "@/lib/format"
import type { AuditEnvelope, DoctorReport } from "@/lib/types"

type Mode = "upload" | "paste"

const TEXT_FILE = /\.(ts|tsx|js|mjs|json|md|txt)$/i
const MAX_FILE_BYTES = 2_000_000

export default function FlowDoctorPage() {
  const [mode, setMode] = useState<Mode>("upload")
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

  const loadExample = (variant: "broken" | "fixed") => {
    setMode("upload")
    applyFiles(variant === "broken" ? BROKEN_EXAMPLE : FIXED_EXAMPLE, `${variant} example`)
    setTestsText(exampleTests)
    setEditTests(false)
  }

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
    <div className="relative min-h-screen overflow-hidden bg-background text-foreground">
      <div className="pointer-events-none absolute inset-x-0 -top-40 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(20,184,166,0.15),transparent)]" />

      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-white/5 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-sky-500 shadow-lg shadow-teal-500/25">
              <Stethoscope className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-[15px] font-semibold leading-tight">Flow Doctor</h1>
              <p className="text-xs text-muted-foreground">Catch the flow bugs that still test green</p>
            </div>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-muted-foreground">powered by Lamatic</span>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[400px_1fr]">
        {/* Input */}
        <section className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 shadow-2xl shadow-black/20">
            <h2 className="text-sm font-semibold">Flow</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Export your flow from Studio (⋮ → Export), then upload the folder.</p>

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
                      mode === m ? "border-teal-500/30 bg-teal-500/10 text-foreground" : "border-white/10 bg-white/[0.02] text-muted-foreground",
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
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-white/15 bg-black/20 px-3 py-3 text-sm text-muted-foreground hover:text-foreground"
                  >
                    <FolderOpen className="h-4 w-4" />
                    {folderLabel ? `${folderLabel} · ${plural(files.length, "file")}` : "Choose folder…"}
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
                        className="w-full rounded-md border border-white/10 bg-black/20 px-3 py-2 text-sm"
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
                    className="min-h-[140px] max-h-[260px] resize-y overflow-y-auto font-mono text-xs [field-sizing:fixed] bg-black/20"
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
                <Button type="button" variant="outline" size="sm" onClick={() => loadExample("broken")} disabled={isLoading} className="gap-1.5 border-white/10 bg-white/[0.02] text-xs text-muted-foreground hover:text-foreground">
                  <Sparkles className="h-3.5 w-3.5" />
                  Load broken example
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => loadExample("fixed")} disabled={isLoading} className="gap-1.5 border-white/10 bg-white/[0.02] text-xs text-muted-foreground hover:text-foreground">
                  <Sparkles className="h-3.5 w-3.5" />
                  Load fixed example
                </Button>
              </div>

              {/* Tests */}
              <div className="space-y-2 border-t border-white/5 pt-4">
                <h2 className="text-sm font-semibold">Tests <span className="font-normal text-muted-foreground">(optional)</span></h2>
                <div className="space-y-1">
                  <Label htmlFor="flow-id" className="text-xs uppercase tracking-wide text-muted-foreground">
                    Deployed flow ID
                  </Label>
                  <Input id="flow-id" autoComplete="off" placeholder="180e22fa-…" className="bg-black/20 font-mono text-xs" value={flowId} onChange={(e) => { clearResult(); setFlowId(e.target.value) }} disabled={isLoading} />
                </div>
                {testsSummary && !editTests ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2.5 text-sm">
                    <span className="font-mono text-xs">{testsSummary}</span>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditTests(true)} disabled={isLoading} className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground">
                      Edit
                    </Button>
                  </div>
                ) : (
                  <Textarea
                    aria-label="Test cases (JSON)"
                    placeholder='[{ "input": { … }, "expect": [{ "path": "answer", "match": "contains", "value": "…" }] }]'
                    className="h-[112px] min-h-[96px] max-h-[220px] resize-y overflow-y-auto font-mono text-xs [field-sizing:fixed] bg-black/20"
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

              {runError && (
                <p className="flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {runError}
                </p>
              )}

              <Button
                type="button"
                onClick={onRun}
                disabled={isLoading || Boolean(blocker)}
                className="w-full gap-2 bg-gradient-to-r from-teal-500 to-sky-500 text-white shadow-lg shadow-teal-500/20 hover:from-teal-400 hover:to-sky-400 disabled:bg-none disabled:bg-white/[0.06] disabled:text-muted-foreground disabled:shadow-none disabled:opacity-100"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Checking…
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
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
              <TestResults tests={result.tests} targetFlowId={result.targetFlowId} />
              {result.audit && <FindingsList findings={result.audit.findings} />}
            </>
          ) : (
            <div className="flex min-h-[460px] items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.01]">
              <div className="max-w-sm px-6 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03]">
                  {isLoading ? <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" /> : <Stethoscope className="h-7 w-7 text-muted-foreground" />}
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
