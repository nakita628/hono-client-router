/** A part of a route path between two slashes. */
export type Segment =
  | { kind: 'static'; value: string }
  | { kind: 'param'; name: string }
  | { kind: 'rest'; name: string }

type SpecialFile = 'renderer' | 'notFound' | 'error' | 'middleware'

type RouteFile = { type: 'route'; dir: string; path: string } | { type: SpecialFile; dir: string }

const SPECIAL = new Map<string, SpecialFile>([
  ['_renderer', 'renderer'],
  ['_404', 'notFound'],
  ['_error', 'error'],
  ['_middleware', 'middleware'],
])

/** The route path of a directory of `src/routes`: `(group)` adds nothing, `[id]` is `:id`. */
export function dirToRoutePath(dir: string): string {
  const parts = dir
    .split('/')
    .filter((part) => part !== '' && !/^\(.+\)$/u.test(part))
    .map((part) => {
      const rest = /^\[\.{3}(.+)\]$/u.exec(part)
      if (rest) {
        return `:${rest[1]}{.+}`
      }
      const param = /^\[(.+)\]$/u.exec(part)
      return param ? `:${param[1]}` : part
    })
  return `/${parts.join('/')}`
}

/**
 * Classifies a file of `src/routes`, given relative to that directory
 * (`posts/[id].tsx`). Returns `undefined` for files that are not routes:
 * tests, declarations, and anything whose name starts with `_`, `-` or `$`.
 */
export function parseRouteFile(file: string): RouteFile | undefined {
  const [, parent, name] = /^(.*?)([^/]+)\.(?:tsx?|jsx?)$/u.exec(file) ?? []
  if (parent === undefined || name === undefined || /\.(?:d|test|spec)$/u.test(name)) {
    return undefined
  }
  const dir = parent.replace(/\/$/u, '')
  if (dir.split('/').some((part) => /^[_\-$]/u.test(part))) {
    return undefined
  }
  const special = SPECIAL.get(name)
  if (special) {
    return { type: special, dir }
  }
  if (/^[_\-$]/u.test(name)) {
    return undefined
  }
  return {
    type: 'route',
    dir,
    path: dirToRoutePath(name === 'index' ? dir : `${dir}/${name}`),
  }
}

/** A directory and the directories above it, from the top: `a/b` gives `['', 'a', 'a/b']`. */
export function ancestors(dir: string): string[] {
  const result = ['']
  let current = ''
  for (const part of dir.split('/').filter(Boolean)) {
    current = current ? `${current}/${part}` : part
    result.push(current)
  }
  return result
}

/** The segments of a route path: `/posts/:id` is a static segment and a param. */
export function compilePath(path: string): Segment[] {
  return path
    .split('/')
    .filter(Boolean)
    .map((part): Segment => {
      const [, name, pattern] = /^:([^{]+)(?:\{(.+)\})?$/u.exec(part) ?? []
      if (name === undefined) {
        return { kind: 'static', value: part }
      }
      // `{.+}` is the only pattern a file name gives: the catch-all of `[...path]`.
      return pattern === undefined ? { kind: 'param', name } : { kind: 'rest', name }
    })
}

const RANK = { static: 0, param: 1, rest: 2 }

/** Orders routes so that the more specific comes first: static, then params, then catch-alls. */
export function compareSegments(a: Segment[], b: Segment[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = a[i]
    const right = b[i]
    if (!left || !right) {
      return left ? 1 : -1
    }
    if (RANK[left.kind] !== RANK[right.kind]) {
      return RANK[left.kind] - RANK[right.kind]
    }
  }
  return 0
}

const decode = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/** The parts of a pathname between its slashes, without the empty ones. */
export const splitPath = (pathname: string) => pathname.split('/').filter(Boolean)

/**
 * Matches the segments of a pathname against a route. With `prefix`, the
 * route may match only the beginning of the pathname.
 */
export function matchSegments(
  segments: Segment[],
  parts: string[],
  prefix = false,
): Record<string, string> | undefined {
  const params: Record<string, string> = {}
  for (const [i, segment] of segments.entries()) {
    const part = parts[i]
    if (part === undefined) {
      return undefined
    }
    if (segment.kind === 'rest') {
      params[segment.name] = parts
        .slice(i)
        .map((rest) => decode(rest))
        .join('/')
      return params
    }
    if (segment.kind === 'static') {
      if (segment.value !== decode(part)) {
        return undefined
      }
    } else {
      params[segment.name] = decode(part)
    }
  }
  return prefix || parts.length === segments.length ? params : undefined
}

/** Fills the params of a route path: `/posts/:id` with `{ id: 1 }` gives `/posts/1`. */
export function buildPath(path: string, params: Record<string, string | number> = {}): string {
  const parts = compilePath(path).map((segment) => {
    if (segment.kind === 'static') {
      return segment.value
    }
    const value = params[segment.name]
    if (value === undefined || value === '') {
      throw new Error(`hono-client-router: the param "${segment.name}" of "${path}" is missing`)
    }
    return segment.kind === 'rest'
      ? String(value)
          .split('/')
          .map((part) => encodeURIComponent(part))
          .join('/')
      : encodeURIComponent(String(value))
  })
  return `/${parts.join('/')}`
}

/** Arrays repeat the key, objects are written as JSON, `undefined` and `null` are left out. */
export function stringifySearch(search: Record<string, unknown> | undefined): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null) {
        params.append(key, typeof item === 'object' ? JSON.stringify(item) : String(item))
      }
    }
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** Navigation options, without the types of the routes. */
export type HrefOptions = {
  to: string
  params?: Record<string, string | number> | undefined
  search?: Record<string, unknown> | undefined
  hash?: string | undefined
}

/** The location of navigation options: `/posts/1?page=2#top`. */
export function buildHref(options: HrefOptions): string {
  const hash =
    options.hash === undefined || options.hash === '' ? '' : `#${options.hash.replace(/^#/u, '')}`
  return `${buildPath(options.to, options.params)}${stringifySearch(options.search)}${hash}`
}

/** A location, whole (`href`) and in its three parts. */
export type ParsedHref = {
  href: string
  pathname: string
  search: string
  hash: string
}

/** Splits a location into its pathname, search and hash, and drops a trailing slash. */
export function parseHref(href: string): ParsedHref {
  const hashIndex = href.indexOf('#')
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : ''
  const rest = hashIndex >= 0 ? href.slice(0, hashIndex) : href
  const searchIndex = rest.indexOf('?')
  const search = searchIndex >= 0 ? rest.slice(searchIndex) : ''
  const raw = searchIndex >= 0 ? rest.slice(0, searchIndex) : rest
  // `/posts/` and `/posts` are the same page.
  const pathname = `/${splitPath(raw).join('/')}`
  return {
    href: `${pathname}${search === '?' ? '' : search}${hash === '#' ? '' : hash}`,
    pathname,
    search: search === '?' ? '' : search,
    hash: hash === '#' ? '' : hash,
  }
}
