/** Small footer on every page. */
// The GitHub link points at the kit on the fork for now; when the PR merges, switch it to
// https://github.com/Lamatic/AgentKit/tree/main/kits/flow-doctor.
export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:px-6">
        <span>
          Built for the Lamatic AgentKit Challenge ·{" "}
          <a href="https://github.com/sharifamlani/AgentKit/tree/feat/flow-doctor/kits/flow-doctor" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
            GitHub
          </a>
        </span>
        <span className="rounded-full border border-border bg-muted px-3 py-1">powered by Lamatic</span>
      </div>
    </footer>
  )
}
