"use client"
// Landing demo: the whole app in one window, playing itself (after Sharif's Apparae landing): numbered step cells
// above whose bar fills while that step plays, one caption line, a browser bar with "Pause tour", and a cursor
// with a label. Every frame is a real capture of /app (docs/design/polish/shoot-tour.cjs); the cursor goes to the
// recorded position of the real control. Hover or "Pause tour" pauses it; a step click shows that step and the
// tour picks up again after 15 s. Reduced motion: one still frame (the fix card) and the steps, no motion.

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import tour from "@/public/landing/tour/tour.json"

const src = (scheme: "light" | "dark", f: string) => `/landing/tour/${scheme}-${f}.jpg`
const pct = (v: number, of: number) => `${(v / of) * 100}%`
const IDLE_MS = 15000
const STILL = "07" // the fix card with Copy

function Frame({ f, alt, className }: { f: string; alt: string; className?: string }) {
  return (
    <picture>
      <source srcSet={src("dark", f)} media="(prefers-color-scheme: dark)" />
      <img src={src("light", f)} alt={alt} className={className} />
    </picture>
  )
}

export function DemoTour() {
  const scenes = tour.scenes
  const [i, setI] = useState(0)
  const [clicking, setClicking] = useState(false)
  const [hover, setHover] = useState(false)
  const [paused, setPaused] = useState(false)
  const [idleUntil, setIdleUntil] = useState(0)
  const [reduce, setReduce] = useState(false)
  const [visible, setVisible] = useState(true)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setReduce(m.matches)
    on()
    m.addEventListener("change", on)
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.2 })
    if (box.current) io.observe(box.current)
    return () => { m.removeEventListener("change", on); io.disconnect() }
  }, [])

  const stopped = reduce || paused || hover || !visible
  useEffect(() => {
    if (stopped) return
    const wait = idleUntil - Date.now()
    if (wait > 0) {
      const t = setTimeout(() => setIdleUntil(0), wait)
      return () => clearTimeout(t)
    }
    const s = scenes[i]
    const press = s.click ? setTimeout(() => setClicking(true), Math.min(1300, s.hold - 500)) : undefined
    const next = setTimeout(() => { setClicking(false); setI((i + 1) % scenes.length) }, s.hold)
    return () => { clearTimeout(press); clearTimeout(next) }
  }, [i, stopped, idleUntil, scenes])

  const s = scenes[i]
  const step = s.step
  const firstOf = (k: number) => scenes.findIndex((x) => x.step === k)
  const stepMs = (k: number) => scenes.filter((x) => x.step === k).reduce((n, x) => n + x.hold, 0)
  const msBefore = (k: number) => scenes.slice(firstOf(step), k).reduce((n, x) => n + x.hold, 0)
  const go = (k: number) => { setClicking(false); setI(firstOf(k)); setIdleUntil(Date.now() + IDLE_MS) }
  const running = !stopped && idleUntil === 0

  const cells = (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Tour steps">
      {tour.steps.map((label, k) => {
        const on = !reduce && k === step
        return (
          <li key={label} className="flex">
            <button
              type="button"
              onClick={() => (reduce ? undefined : go(k))}
              aria-current={on ? "step" : undefined}
              className={cn(
                "relative flex min-h-12 w-full items-center gap-2 overflow-hidden rounded-lg border bg-card px-3 text-left text-sm",
                on ? "border-brand font-semibold text-foreground" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-xs", on ? "border-brand bg-brand text-primary-foreground" : "border-border")}>{k + 1}</span>
              <span className="truncate">{label}</span>
              {on && (
                <span
                  key={`${i}-${running}`}
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 h-0.5 bg-brand"
                  style={running
                    ? { animation: `fd-fill ${stepMs(k)}ms linear forwards`, animationDelay: `-${msBefore(i)}ms` }
                    : { width: `${(msBefore(i) / stepMs(k)) * 100}%` }}
                />
              )}
            </button>
          </li>
        )
      })}
    </ol>
  )

  const bar = (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-muted px-4 py-2">
      <span aria-hidden="true" className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" /></span>
      <span className="justify-self-center truncate rounded-md border border-border bg-card px-3 py-1 font-mono text-xs text-muted-foreground">flow-doctor · /app</span>
      {reduce ? <span /> : (
        <button type="button" onClick={() => { setPaused((v) => !v); setIdleUntil(0) }} className="rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          {paused ? "Play tour" : "Pause tour"}
        </button>
      )}
    </div>
  )

  return (
    <div ref={box} data-demo-tour className="space-y-3">
      {cells}
      <p aria-live="polite" className="min-h-6 text-center text-[15px] text-muted-foreground">{reduce ? scenes.find((x) => x.f === STILL)?.line : s.line}</p>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        {bar}
        <div className="relative w-full overflow-hidden bg-background" style={{ aspectRatio: `${tour.w} / ${tour.h}` }}>
          {reduce ? (
            <Frame f={STILL} alt="Flow Doctor app: fix card #1 with what to type and a Copy button." className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <>
              {scenes.map((x, k) => (
                <Frame
                  key={x.f}
                  f={x.f}
                  alt={k === i ? `Flow Doctor app, step ${x.step + 1}: ${tour.steps[x.step]}` : ""}
                  className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-500", k === i ? "opacity-100" : "opacity-0")}
                />
              ))}
              <div className="pointer-events-none absolute flex items-start gap-1 transition-[left,top] duration-[800ms] ease-in-out" style={{ left: pct(s.x, tour.w), top: pct(s.y, tour.h) }} aria-hidden="true">
                <span className={cn("absolute -left-5 -top-5 h-10 w-10 rounded-full bg-brand/35 transition-all duration-200", clicking ? "scale-100 opacity-100" : "scale-50 opacity-0")} />
                <svg width="22" height="22" viewBox="0 0 24 24" className="relative drop-shadow">
                  <path d="M4 2l15 10.5-6.6 1.1 3.9 7.4-2.9 1.5-3.9-7.4L4 19.5z" fill="#ffffff" stroke="#12202B" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
                {s.label && <span className="relative mt-4 whitespace-nowrap rounded bg-brand px-2 py-0.5 text-xs font-semibold text-primary-foreground">{s.label}</span>}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="text-center">
        <Link href="/app?example=broken" className="text-sm font-semibold text-brand underline-offset-2 hover:underline">Open the full app →</Link>
      </div>
      <style>{`@keyframes fd-fill { from { width: 0 } to { width: 100% } }`}</style>
    </div>
  )
}
