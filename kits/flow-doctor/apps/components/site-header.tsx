"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { LogoMark } from "@/components/logo-mark"

const TABS = [
  { href: "/", label: "Home" },
  { href: "/app", label: "App" },
  { href: "/how", label: "How we built it" },
]

/** The tab bar on every page: mark, the three tabs (current one highlighted), and "Try it". */
export function SiteHeader() {
  const path = usePathname()
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-6 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Flow Doctor home">
          <LogoMark size={32} />
          <span className="hidden text-[15px] leading-none tracking-tight sm:inline">
            <b className="font-extrabold">Flow</b> Doctor
          </span>
        </Link>
        <nav className="flex min-w-0 items-center gap-1 overflow-x-auto" aria-label="Pages">
          {TABS.map((t) => {
            const on = t.href === "/" ? path === "/" : path.startsWith(t.href)
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors",
                  on ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </Link>
            )
          })}
        </nav>
        <Link
          href="/app"
          className="ml-auto shrink-0 rounded-md bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Try it
        </Link>
      </div>
    </header>
  )
}
