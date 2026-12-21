// WID-12: a link such as `/?add=manual` (a Home Screen widget's button) opens quick add.
// The app may first send the person to sign in or unlock, which lands on `/` and drops
// the link's search, so the ask is noted for this tab before the router starts and taken
// once the app's frame is up. Only the option's name is kept, never user data.

export type QuickAddLaunch = 'manual' | 'scan'

const PARAM = 'add'
const KEY = 'mirador.quickAddLaunch'
const OPTIONS: readonly QuickAddLaunch[] = ['manual', 'scan']

function isLaunch(value: string | null): value is QuickAddLaunch {
  return value !== null && (OPTIONS as readonly string[]).includes(value)
}

/**
 * Notes a quick add ask from the address and takes it out of the address, so a reload or
 * a shared link doesn't open the form again. Call once, before the router reads the URL.
 */
export function noteQuickAddLaunch(
  location: Pick<Location, 'href'> = window.location,
  history: Pick<History, 'replaceState' | 'state'> = window.history,
  storage: Pick<Storage, 'setItem'> = window.sessionStorage,
) {
  const url = new URL(location.href)
  if (!url.searchParams.has(PARAM)) return
  const value = url.searchParams.get(PARAM)
  url.searchParams.delete(PARAM)
  history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  if (isLaunch(value)) storage.setItem(KEY, value)
}

/** The noted ask, if any. Reading leaves it in place, so a render can run twice. */
export function readQuickAddLaunch(
  storage: Pick<Storage, 'getItem'> = window.sessionStorage,
): QuickAddLaunch | null {
  const value = storage.getItem(KEY)
  return isLaunch(value) ? value : null
}

/** Forgets the noted ask once quick add has opened, so it opens only once. */
export function forgetQuickAddLaunch(storage: Pick<Storage, 'removeItem'> = window.sessionStorage) {
  storage.removeItem(KEY)
}
