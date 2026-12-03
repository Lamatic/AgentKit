/* Landing demo: a real screenshot of the app's report (broken example plus the answer check), in an app
   window that scrolls slowly. Light and dark shots follow the theme; reduced motion gets a plain scroll box. */
export function DemoWindow() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b border-border bg-muted px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-border" />
        <span className="h-2.5 w-2.5 rounded-full bg-border" />
        <span className="h-2.5 w-2.5 rounded-full bg-border" />
        <span className="ml-3 font-mono text-xs text-muted-foreground">flow-doctor · /app · broken example</span>
      </div>
      <div className="fd-demo relative h-[520px] overflow-hidden bg-background">
        <picture>
          <source srcSet="/landing/report-dark.webp" media="(prefers-color-scheme: dark)" />
          <img src="/landing/report-light.webp" alt="Flow Doctor report for the broken example: FAIL, then numbered fix cards with what failed, where, and what to type." className="fd-demo-img mx-auto block w-full max-w-[680px]" />
        </picture>
      </div>
      <style>{`
        @keyframes fd-demo-scroll { 0%, 8% { transform: translateY(0) } 92%, 100% { transform: translateY(calc(-100% + 520px)) } }
        .fd-demo-img { animation: fd-demo-scroll 36s ease-in-out infinite alternate }
        .fd-demo:hover .fd-demo-img { animation-play-state: paused }
        @media (prefers-reduced-motion: reduce) { .fd-demo { overflow-y: auto } .fd-demo-img { animation: none } }
      `}</style>
    </div>
  )
}
