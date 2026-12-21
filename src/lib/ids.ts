/** Returns a new unique id, prefixed so ids stay readable in exports (`m…` model, `i…` instance, `w…` wall). */
export function createId(prefix: string): string {
  return prefix + crypto.randomUUID().replaceAll('-', '').slice(0, 12)
}
