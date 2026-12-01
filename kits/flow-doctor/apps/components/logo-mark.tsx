/** Flow Doctor mark: a signal trace that ends on a node. Colors follow the theme tokens. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--tile)" />
      <path d="M4.5 17.5h5.5l2.6-7.5 4.2 13 2.6-5.5h2.2" fill="none" stroke="var(--mark)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25.2" cy="17.5" r="2.9" fill="var(--mark-dot)" />
    </svg>
  )
}
