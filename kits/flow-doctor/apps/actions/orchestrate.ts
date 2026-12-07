"use server"

import lamaticConfig from "../../lamatic.config"
import { getLamaticClient } from "@/lib/lamatic-client"
import { mapWithConcurrency, parseFlowOutput } from "@/lib/eval"
import { flowRunError } from "@/lib/format"
import type { AuditEnvelope, AuditReport, CheckResult, DoctorReport, TestCase } from "@/lib/types"

// Test cases run one at a time: the target flow may call rate-limited providers, and a
// checker should prefer reliable over fast.
const CONCURRENCY = 1

// Upper bound on a single flow call so one stuck request can't hang the whole run.
const FLOW_TIMEOUT_MS = 30_000

const MAX_TESTS = 20

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/** Resolve a deployed flow ID from the kit's lamatic.config step definitions. */
function resolveFlowId(stepId: string): string {
  const step = lamaticConfig.steps.find((s) => s.id === stepId)
  if (!step?.envKey) {
    throw new Error(`lamatic.config has no step "${stepId}" with an envKey`)
  }
  const value = process.env[step.envKey]
  if (!value) {
    throw new Error(`Missing environment variable "${step.envKey}" for flow "${stepId}"`)
  }
  return value
}

/** Execute a flow and return its response body (the API Response step's mapping). */
async function runFlow(flowId: string, inputs: Record<string, unknown>, label: string): Promise<Record<string, unknown>> {
  const resData = await withTimeout(getLamaticClient().executeFlow(flowId, inputs), FLOW_TIMEOUT_MS, label)
  const envelope = resData as { result?: Record<string, unknown>; status?: string; message?: string }
  if (!envelope?.result) {
    throw new Error(`${label} returned no result${envelope?.message ? `: ${envelope.message}` : ""}`)
  }
  return envelope.result
}

async function runAudit(envelope: AuditEnvelope): Promise<AuditReport> {
  const result = await runFlow(resolveFlowId("flow-doctor-audit"), { flow: JSON.stringify(envelope) }, "Audit flow")
  return parseFlowOutput<AuditReport>(result.report, "Audit flow")
}

async function runTest(targetFlowId: string, test: TestCase, index: number, checkFlowId: string): Promise<CheckResult> {
  const name = test.name || `Test ${index + 1}`
  let actual: unknown
  try {
    actual = await runFlow(targetFlowId, test.input, "Your flow")
  } catch (error) {
    return { name, status: "error", verdicts: [], leaks: [], error: flowRunError(error instanceof Error ? error.message : "Flow run failed", targetFlowId) }
  }
  const result = await runFlow(checkFlowId, { request: JSON.stringify({ name, actual, expect: test.expect }) }, "Check flow")
  return parseFlowOutput<CheckResult>(result.result, "Check flow")
}

function validateTests(tests: unknown): TestCase[] {
  if (!Array.isArray(tests)) throw new Error("Tests must be a JSON list of { input, expect }")
  if (tests.length > MAX_TESTS) throw new Error(`At most ${MAX_TESTS} tests per run`)
  return tests.map((t, i) => {
    if (!t || typeof t !== "object" || typeof (t as TestCase).input !== "object" || !Array.isArray((t as TestCase).expect)) {
      throw new Error(`Test ${i + 1} needs an "input" object and an "expect" list`)
    }
    return t as TestCase
  })
}

/** Audit a flow and, if a flow ID and tests are given, run each test and check the answers. */
export async function runFlowDoctor(
  envelope: AuditEnvelope | null,
  targetFlowId: string,
  tests: unknown,
): Promise<{ success: boolean; data?: DoctorReport; error?: string }> {
  try {
    const cases = tests == null ? [] : validateTests(tests)
    if (cases.length && !targetFlowId.trim()) throw new Error("Add the flow's ID to run tests")
    // Without a flow, tests can still run on their own; the wiring is then left unchecked.
    const hasFlow = Boolean(envelope?.flow?.trim())
    if (!hasFlow && !cases.length) throw new Error("Upload an exported flow folder or paste a flow file, or add a flow ID and test cases")

    const audit = hasFlow && envelope ? await runAudit(envelope) : null
    let results: CheckResult[] = []
    if (cases.length) {
      const checkFlowId = resolveFlowId("flow-doctor-check")
      results = await mapWithConcurrency(cases, CONCURRENCY, (test, i) => runTest(targetFlowId.trim(), test, i, checkFlowId))
    }
    return { success: true, data: { audit, tests: results, ...(cases.length ? { targetFlowId: targetFlowId.trim() } : {}) } }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Flow Doctor run failed" }
  }
}
