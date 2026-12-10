/**
 * App logo: the same drawing as public/favicon.svg (and src-tauri/icons/app-icon.svg), shown from that file
 * so that there is only one copy of it.
 */
export function Logo({ size = 40 }: { size?: number }) {
  return <img src="/favicon.svg" width={size} height={size} alt="PokeHop" draggable={false} />
}
