// One list of things to fix for options B and C: each wiring problem once, with the failed answers it
// explains attached, plus failed answers whose cause the upload doesn't show.
import { testLines, type TestLine } from "@/lib/format"
import { lineFix, typeThis, wherePlain, type TypeThis, type Where } from "@/lib/fix-plan"
import type { CheckResult, Finding } from "@/lib/types"

export interface FixItem {
  key: string
  warn: boolean
  finding?: Finding
  answers: { test: string; line: TestLine }[]
  where: Where
  type?: TypeThis | null
  fix: string
}

export function fixItems(tests: CheckResult[], findings: Finding[]): FixItem[] {
  const sorted = [...findings].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1))
  const own = new Map<Finding, FixItem>()
  const items = sorted.map((f, i) => {
    const it: FixItem = { key: `f${i}`, warn: f.severity !== "error", finding: f, answers: [], where: wherePlain(f), type: typeThis(f), fix: f.fix }
    own.set(f, it)
    return it
  })
  const loose: FixItem[] = []
  for (const t of tests)
    for (const l of testLines(t)) {
      const fx = l.pass ? null : lineFix(l, findings)
      if (!fx) continue
      const host = fx.cause && own.get(fx.cause)
      if (host) host.answers.push({ test: t.name, line: l })
      else loose.push({ key: `t-${t.name}-${l.path}`, warn: false, answers: [{ test: t.name, line: l }], where: fx.where, type: fx.type, fix: fx.fix })
    }
  return [...items.filter((i) => i.answers.length), ...loose, ...items.filter((i) => !i.answers.length)]
}

/** Which item fixes this failed answer (for the tests strip pointers). */
export const itemFor = (items: FixItem[], test: string, path: string) =>
  items.findIndex((it) => it.answers.some((a) => a.test === test && a.line.path === path))
