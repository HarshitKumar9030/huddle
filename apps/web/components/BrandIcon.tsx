import type { SimpleIcon } from 'simple-icons'

/** a brand mark from Simple Icons (CC0), in the brand's colour unless told otherwise */
export function BrandIcon({ icon, size = 18, color, title }: { icon: SimpleIcon; size?: number; color?: string; title?: string }) {
  return (
    <svg role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title} width={size} height={size} viewBox="0 0 24 24" fill={color ?? `#${icon.hex}`}>
      <path d={icon.path} />
    </svg>
  )
}
