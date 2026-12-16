/** How the location changed: a new entry, the current entry replaced, or back and forward. */
export type HistoryAction = 'PUSH' | 'REPLACE' | 'POP'

/** Where the router reads and writes the location: the path, the hash, or memory. */
export type RouterHistory = {
  /** The current location as the router sees it: `/path?search#hash`. */
  location: () => string
  push: (href: string) => void
  replace: (href: string) => void
  go: (delta: number) => void
  /** The value for an `href` attribute that leads to the router's `href`. */
  createHref: (href: string) => string
  listen: (listener: (action: HistoryAction) => void) => () => void
}

function createHistory(options: {
  location: () => string
  write: (href: string, replace: boolean) => void
  go: (delta: number) => void
  createHref: (href: string) => string
  onPop: (notify: () => void) => void
}): RouterHistory {
  const listeners = new Set<(action: HistoryAction) => void>()
  const notify = (action: HistoryAction) => {
    for (const listener of listeners) {
      listener(action)
    }
  }
  options.onPop(() => notify('POP'))
  return {
    location: options.location,
    push(href) {
      options.write(href, false)
      notify('PUSH')
    },
    replace(href) {
      options.write(href, true)
      notify('REPLACE')
    },
    go: options.go,
    createHref: options.createHref,
    listen(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** `/app/` becomes `/app`; `/`, `./` and an empty string become no base at all. */
function normalizeBase(base: string | undefined): string {
  if (base === undefined || !base.startsWith('/')) {
    return ''
  }
  return base.replace(/\/+$/u, '')
}

/**
 * History backed by the History API: `/path?search#hash`. `base` is the
 * path the app is served under (`/repo/`), and is not part of the routes.
 */
export function createBrowserHistory(opts: { base?: string; window?: Window } = {}): RouterHistory {
  const win = opts.window ?? window
  const base = normalizeBase(opts.base)
  const createHref = (href: string) => `${base}${href}`
  return createHistory({
    location: () => {
      const { pathname, search, hash } = win.location
      const inBase =
        base && (pathname === base || pathname.startsWith(`${base}/`))
          ? pathname.slice(base.length)
          : pathname
      return `${inBase || '/'}${search}${hash}`
    },
    write: (href, replace) =>
      replace
        ? win.history.replaceState(null, '', createHref(href))
        : win.history.pushState(null, '', createHref(href)),
    go: (delta) => win.history.go(delta),
    createHref,
    onPop: (notify) => win.addEventListener('popstate', notify),
  })
}

// A URL made of the hash alone is resolved against the current page, so
// the path and the search of the page stay as they are.
const hashHref = (href: string) => `#${href}`

/**
 * History that keeps the route in the URL hash: `/repo/#/path?search`. The
 * server only ever sees one URL, so the app runs on static hosting such as
 * GitHub Pages without rewrites.
 */
export function createHashHistory(opts: { window?: Window } = {}): RouterHistory {
  const win = opts.window ?? window
  return createHistory({
    location: () => {
      const href = win.location.hash.slice(1)
      return href.startsWith('/') ? href : `/${href}`
    },
    write: (href, replace) =>
      replace
        ? win.history.replaceState(null, '', hashHref(href))
        : win.history.pushState(null, '', hashHref(href)),
    go: (delta) => win.history.go(delta),
    createHref: hashHref,
    // Covers back and forward, links written as `<a href="#/path">`, and the address bar.
    onPop: (notify) => win.addEventListener('popstate', notify),
  })
}

/** History kept in memory, for tests and environments without a URL. */
export function createMemoryHistory(opts: { initialEntries?: string[] } = {}): RouterHistory {
  const entries = [...(opts.initialEntries ?? ['/'])]
  let index = entries.length - 1
  let pop: (() => void) | undefined = undefined
  return createHistory({
    location: () => entries[index] ?? '/',
    write: (href, replace) => {
      if (replace) {
        entries[index] = href
      } else {
        entries.splice(index + 1, entries.length, href)
        index += 1
      }
    },
    go: (delta) => {
      const next = Math.min(Math.max(index + delta, 0), entries.length - 1)
      if (next !== index) {
        index = next
        // Like the browser, a traversal is reported asynchronously.
        queueMicrotask(() => pop?.())
      }
    },
    createHref: (href) => href,
    onPop: (notify) => {
      pop = notify
    },
  })
}
