"use client"
// Landing demo: the whole app in a window with an automatic cursor tour. Every frame is a real capture of /app
// (docs/design/polish/shoot-tour.cjs) and the cursor goes to the recorded position of the real control.
// Pauses on hover; with reduced motion it shows the four steps as still frames.

import { useEffect, useState } from "react"
import Link from "next/link"
import { cn } from "@/lib/utils"
import tour from "@/public/landing/tour/tour.json"

const src = (scheme: "light" | "dark", f: string) => `/landing/tour/${scheme}-${f}.jpg`
const pct = (v: number, of: number) => `${(v / of) * 100}%`

function Frame({ f, alt, className }: { f: string; alt: string; className?: string }) {
  return (
    <picture>
      <source srcSet={src("dark", f)} media="(prefers-color-scheme: dark)" />
      <img src={src("light", f)} alt={alt} className={className} />
    </picture>
  )
}

function WindowBar() {
  return (
    <div className="flex items-center gap-2 border-b border-border bg-muted px-4 py-2.5">
      <span className="h-2.5 w-2.5 rounded-full bg-border" />
      <span className="h-2.5 w-2.5 rounded-full bg-border" />
      <span className="h-2.5 w-2.5 rounded-full bg-border" />
      <span className="ml-3 font-mono text-xs text-muted-foreground">flow-doctor · /app</span>
    </div>
  )
}

export function DemoTour() {
  const scenes = tour.scenes
  const [i, setI] = useState(0)
  const [clicking, setClicking] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reduce, setReduce] = useState(false)

  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setReduce(m.matches)
    on()
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])

  useEffect(() => {
    if (reduce || paused) return
    const s = scenes[i]
    const press = s.click ? setTimeout(() => setClicking(true), Math.min(1100, s.hold - 450)) : undefined
    const next = setTimeout(() => {
      setClicking(false)
      setI((i + 1) % scenes.length)
    }, s.hold)
    return () => {
      clearTimeout(press)
      clearTimeout(next)
    }
  }, [i, paused, reduce, scenes])

  const step = scenes[i].step
  const firstOf = (k: number) => scenes.findIndex((s) => s.step === k)

  if (reduce) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {tour.steps.map((label, k) => (
            <figure key={label} className="overflow-hidden rounded-2xl border border-border bg-card">
              <Frame f={scenes[firstOf(k)].f} alt={label} className="block w-full" />
              <figcaption className="border-t border-border px-4 py-2 text-sm font-semibold">{k + 1} · {label}</figcaption>
            </figure>
          ))}
        </div>
        <Link href="/app?example=broken" className="inline-block text-sm font-semibold text-brand underline-offset-2 hover:underline">Open the full app →</Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <WindowBar />
        <div className="relative w-full overflow-hidden" style={{ aspectRatio: `${tour.w} / ${tour.h}` }}>
          {scenes.map((s, k) => (
            <Frame
              key={s.f}
              f={s.f}
              alt={k === i ? `Flow Doctor app, step ${s.step + 1}: ${tour.steps[s.step]}` : ""}
              className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-300", k === i ? "opacity-100" : "opacity-0")}
            />
          ))}
          <div className="pointer-events-none absolute transition-[left,top] duration-700 ease-in-out" style={{ left: pct(scenes[i].x, tour.w), top: pct(scenes[i].y, tour.h) }} aria-hidden="true">
            <span className={cn("absolute -left-5 -top-5 h-10 w-10 rounded-full bg-brand/35 transition-all duration-200", clicking ? "scale-100 opacity-100" : "scale-50 opacity-0")} />
            <svg width="22" height="22" viewBox="0 0 24 24" className="relative drop-shadow">
              <path d="M4 2l15 10.5-6.6 1.1 3.9 7.4-2.9 1.5-3.9-7.4L4 19.5z" fill="#ffffff" stroke="#12202B" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
          </div>
          {paused && <span className="absolute right-3 top-3 rounded-full bg-foreground/80 px-2.5 py-0.5 text-xs font-medium text-background">Paused</span>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {tour.steps.map((label, k) => (
          <button
            key={label}
            type="button"
            onClick={() => { setClicking(false); setI(firstOf(k)) }}
            aria-current={k === step ? "step" : undefined}
            className={cn("rounded-full border px-3 py-1 text-sm transition-colors", k === step ? "border-brand bg-brand-soft font-semibold text-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground")}
          >
            {k + 1} · {label}
          </button>
        ))}
        <Link href="/app?example=broken" className="ml-auto text-sm font-semibold text-brand underline-offset-2 hover:underline">Open the full app →</Link>
      </div>
    </div>
  )
}
