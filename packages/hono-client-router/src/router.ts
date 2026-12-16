import type { Context, ErrorHandler, Handler, Next, NotFoundHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { Fragment, createElement, useContext } from 'hono/jsx/dom'
import type { Child, FC } from 'hono/jsx/dom'
// `Hono` with the smallest of its routers.
import { Hono } from 'hono/tiny'

import { RenderPropsContext } from './context.js'
import type { HistoryAction, RouterHistory } from './history.js'
import {
  ancestors,
  buildHref,
  compareSegments,
  compilePath,
  dirToRoutePath,
  matchSegments,
  parseHref,
  parseRouteFile,
  splitPath,
} from './path.js'
import type { HrefOptions, ParsedHref, Segment } from './path.js'
import { Store } from './store.js'

/** The options of `createRouter()`. */
export type RouterOptions = {
  /**
   * The files of `src/routes`, by their path: modules, or functions that
   * import them (the result of `import.meta.glob`).
   */
  routes: Record<string, unknown>
  /** The part of the keys of `routes` that is the routes directory. @default '/src/routes' */
  root?: string | undefined
  history: RouterHistory
}

/** A location as the router sees it: without the base, and without the `#` of hash mode. */
export type Location = ParsedHref

/** A layout as the router holds it: the props are those of `c.render()`, whatever they are. */
export type LayoutComponent = (
  props: Record<string, unknown> & { children?: Child },
) => ReturnType<FC>

type View = {
  id: number
  content: Child
  props: Record<string, unknown>
  Layout: LayoutComponent
  /** The view of an `_error.tsx`, or the built-in one. */
  isError: boolean
}

/** What the router shows and is doing; `useRouterState()` reads it. */
export type RouterState = {
  /** `'loading'` from the start of a navigation until its page is on screen. */
  status: 'idle' | 'loading'
  /** The location of the page on screen. */
  location: Location
  /** The path of its route (`/posts/:id`), or `undefined` on a 404. */
  routePath: string | undefined
  params: Record<string, string>
  view: View | undefined
}

type RouteEntry = {
  path: string
  segments: Segment[]
  file: string
  dir: string
}
type DirEntry = {
  segments: Segment[]
  depth: number
  renderer?: string
  notFound?: string
  error?: string
  middleware?: string
}
/** What a navigation leaves behind while it runs through the Hono app. */
type Visit = {
  /** The last `c.render()`. */
  rendered: { content: Child; props: Record<string, unknown> } | undefined
  routePath: string | undefined
  params: Record<string, string>
  /** The directory whose layout the page is shown in. */
  dir: string
  isError: boolean
  /** An error thrown while the page on screen rendered: the visit only shows the error page. */
  renderError: Error | undefined
}

// Marks the response of `c.render()`. Hono copies headers when a response
// replaces another, so the mark survives where the object would not.
const RENDERED = 'x-hono-client-router'

const Passthrough: LayoutComponent = (props) => createElement(Fragment, {}, props.children)

/**
 * What a file of `src/routes` exports is only known when it is imported: a function is taken
 * for what its file name says it is.
 */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- the type parameter is the claim the caller makes
function isFunction<T>(value: unknown): value is T {
  return typeof value === 'function'
}

const defaultExport = (mod: unknown): unknown =>
  typeof mod === 'object' && mod !== null && 'default' in mod ? mod.default : undefined

/** A component as `createElement` takes it. */
type PageComponent = Exclude<Parameters<typeof createElement>[0], string>

type Render = (content: Child, props?: Record<string, unknown>) => Response | Promise<Response>

// `c.render()` takes what the app declares in `ContextRenderer`, which is not known here.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
const render = (c: Context, content: Child) => (c.render as Render)(content)

const isRedirect = (res: Response) =>
  res.status >= 300 && res.status < 400 && res.headers.has('location')

function toHandlers(file: string, mod: unknown, isRoute: boolean): Handler[] {
  const exported = defaultExport(mod)
  if (Array.isArray(exported)) {
    return exported.filter((handler) => isFunction<Handler>(handler))
  }
  // A function exported by a route file is the component of the page, so
  // that it can use hooks. In `_middleware` it is a handler.
  if (isRoute && isFunction<PageComponent>(exported)) {
    return [(c) => render(c, createElement(exported, {}))]
  }
  if (isFunction<Handler>(exported)) {
    return [exported]
  }
  throw new Error(`hono-client-router: ${file} has no default export that is a route`)
}

/** Runs handlers the way Hono does: each may answer, or call `next()` and let the rest answer. */
async function dispatch(handlers: Handler[], c: Context, next: Next): Promise<void> {
  const run = async (index: number): Promise<void> => {
    const handler = handlers[index]
    if (!handler) {
      await next()
      return
    }
    let called = false
    const res: unknown = await handler(c, () => {
      if (called) {
        throw new Error('hono-client-router: next() called multiple times')
      }
      called = true
      return run(index + 1)
    })
    if (res instanceof Response && !c.finalized) {
      // oxlint-disable-next-line no-param-reassign -- this is how a handler answers: Hono's own dispatch sets `c.res`
      c.res = res
    }
  }
  await run(0)
}

/** Scrolls to the element a hash names, or to the top. */
function scrollTo(hash: string): void {
  const target = hash === '' ? null : document.getElementById(decodeURIComponent(hash.slice(1)))
  if (target) {
    target.scrollIntoView()
  } else {
    window.scrollTo(0, 0)
  }
}

/** The body of a response, which is left unread for the error page. */
async function readText(res: Response): Promise<string> {
  try {
    return await res.clone().text()
  } catch {
    return ''
  }
}

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)))

function DefaultError({ error }: { error?: Error }) {
  return createElement(
    'div',
    { role: 'alert' },
    createElement('h1', {}, 'Internal Error'),
    createElement('pre', {}, error?.message ?? ''),
  )
}

/** The router of an app: it follows the history and renders the route of the location. */
export class Router {
  readonly history: RouterHistory
  readonly store: Store<RouterState>
  private readonly modules = new Map<string, unknown>()
  private readonly imports = new Map<string, Promise<unknown>>()
  private readonly routes: RouteEntry[] = []
  private readonly dirs = new Map<string, DirEntry>()
  private readonly layouts = new Map<string, LayoutComponent>()
  private readonly visits = new WeakMap<Request, Visit>()
  private app: Hono | undefined
  private navigation = 0
  private redirects = 0
  private views = 0
  private controller: AbortController | undefined
  private current: Promise<void> = Promise.resolve()
  private stop: (() => void) | undefined
  /** The title of the document itself, for the pages that give none. */
  private readonly title = typeof document === 'undefined' ? '' : document.title

  constructor(options: RouterOptions) {
    this.history = options.history
    const root = (options.root ?? '/src/routes').replace(/\/+$/u, '')
    for (const [key, mod] of Object.entries(options.routes)) {
      const file = (key.startsWith(`${root}/`) ? key.slice(root.length) : key).replace(
        /^(?:\.?\/)+/u,
        '',
      )
      const parsed = parseRouteFile(file)
      if (!parsed) {
        continue
      }
      this.modules.set(file, mod)
      for (const dir of ancestors(parsed.dir)) {
        if (!this.dirs.has(dir)) {
          this.dirs.set(dir, {
            segments: compilePath(dirToRoutePath(dir)),
            depth: dir ? dir.split('/').length : 0,
          })
        }
      }
      if (parsed.type === 'route') {
        this.routes.push({
          path: parsed.path,
          segments: compilePath(parsed.path),
          file,
          dir: parsed.dir,
        })
      } else {
        const entry = this.dirs.get(parsed.dir)
        if (entry) {
          entry[parsed.type] = file
        }
      }
    }
    this.routes.sort((a, b) => compareSegments(a.segments, b.segments))
    this.store = new Store<RouterState>({
      status: 'idle',
      location: parseHref(this.history.location()),
      routePath: undefined,
      params: {},
      view: undefined,
    })
  }

  get state(): RouterState {
    return this.store.get()
  }

  /** The route paths of the app, most specific first. */
  get paths(): string[] {
    return this.routes.map((route) => route.path)
  }

  /** Follows the history, and loads the page of the current location. */
  start(): Promise<void> {
    this.stop ??= this.history.listen((action) => {
      this.current = this.load(action)
    })
    this.current = this.load('POP')
    return this.current
  }

  dispose(): void {
    this.stop?.()
    this.stop = undefined
    this.controller?.abort()
    this.navigation += 1
  }

  /** The location (`/posts/1?page=2#top`) of navigation options, or of a path as it is. */
  buildHref(to: string | HrefOptions): string {
    if (typeof to === 'string') {
      return parseHref(to.startsWith('/') ? to : `/${to}`).href
    }
    return buildHref(to)
  }

  /** The value of an `href` attribute for a location: prefixed with the base, or with `#` in hash mode. */
  createHref(href: string): string {
    return this.history.createHref(href)
  }

  /** Resolves when the page is on screen, or when another navigation took over. */
  navigate(
    to: string | HrefOptions,
    options: { replace?: boolean | undefined } = {},
  ): Promise<void> {
    const href = this.buildHref(to)
    // Going where we already are must not add an entry to the history.
    if (options.replace === true || href === parseHref(this.history.location()).href) {
      this.history.replace(href)
    } else {
      this.history.push(href)
    }
    return this.current
  }

  /** Imports the files a location needs, without running its handlers. */
  async preload(href: string): Promise<void> {
    const found = this.match(splitPath(parseHref(href).pathname))
    if (!found) {
      return
    }
    const files = [found.route.file]
    for (const dir of ancestors(found.route.dir)) {
      const entry = this.dirs.get(dir)
      files.push(...[entry?.middleware, entry?.renderer].filter((file) => file !== undefined))
    }
    try {
      await Promise.all(files.map((file) => this.import(file)))
    } catch {
      // A preload that fails is not an error yet: the navigation imports the files again.
    }
  }

  /**
   * An error thrown while rendering the page: shows `_error.tsx` in its place.
   * @internal
   */
  renderFailed(error: unknown, viewId: number): Promise<void> {
    const view = this.state.view
    if (view?.id === viewId && !view.isError) {
      this.current = this.load('POP', toError(error))
    }
    return this.current
  }

  /** The nearest directory, from `dir` upwards, that has the special file, and that file. */
  private owner(
    dir: string,
    kind: 'notFound' | 'error',
  ): { dir: string; file: string } | undefined {
    let nearest: { dir: string; file: string } | undefined = undefined
    for (const ancestor of ancestors(dir)) {
      const file = this.dirs.get(ancestor)?.[kind]
      if (file !== undefined) {
        nearest = { dir: ancestor, file }
      }
    }
    return nearest
  }

  private match(parts: string[]) {
    for (const route of this.routes) {
      const params = matchSegments(route.segments, parts)
      if (params) {
        return { route, params }
      }
    }
    return undefined
  }

  /** The deepest directory of `src/routes` that the pathname is under. */
  private nearestDir(parts: string[]): string {
    let nearest = ''
    let depth = -1
    for (const [dir, entry] of this.dirs) {
      if (entry.depth > depth && matchSegments(entry.segments, parts, true)) {
        nearest = dir
        depth = entry.depth
      }
    }
    return nearest
  }

  private import(file: string): Promise<unknown> {
    let pending = this.imports.get(file)
    if (!pending) {
      const mod = this.modules.get(file)
      pending = Promise.resolve(isFunction<() => unknown>(mod) ? mod() : mod)
      this.imports.set(file, pending)
      // A failed import (offline, a deploy that removed the chunk) can be tried again.
      // oxlint-disable-next-line promise/prefer-await-to-then -- a side effect of the rejection; the callers await `pending` itself
      pending.catch(() => this.imports.delete(file))
    }
    return pending
  }

  /**
   * The routes as a Hono app. A navigation is a request to it, so `c` is
   * Hono's `Context`, and Hono middleware runs as it does on a server.
   */
  private createApp(): Hono {
    const app = new Hono()
    const visitOf = (c: Context) => {
      const visit = this.visits.get(c.req.raw)
      if (!visit) {
        throw new Error('hono-client-router: a request that is not a navigation')
      }
      return visit
    }

    app.use(async (c, next) => {
      const visit = visitOf(c)
      c.setRenderer((content: Child, props?: Record<string, unknown>) => {
        visit.rendered = { content, props: props ?? {} }
        // Through `c.body()`, so that `c.status()` and `c.header()` apply.
        return c.body(null, { headers: { [RENDERED]: '1' } })
      })
      if (visit.renderError) {
        throw visit.renderError
      }
      await next()
      const res = c.res
      if (!res.headers.has(RENDERED) && !isRedirect(res)) {
        // An answer that is not a page, such as the `c.json(result, 400)` of
        // a validator that rejected the query: the error page shows it.
        const message = await readText(res)
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the status of a response that exists is one a response can have
        const status = res.status as ConstructorParameters<typeof HTTPException>[0]
        throw new HTTPException(status, { res, message: message || `${res.status}` })
      }
    })

    // Registered most specific first: Hono asks the routes in this order.
    for (const route of this.routes) {
      app.get(route.path, async (c, next) => {
        const visit = visitOf(c)
        visit.routePath = route.path
        visit.params = c.req.param() as Record<string, string>
        visit.dir = route.dir
        const middleware = ancestors(route.dir)
          .map((ancestor) => this.dirs.get(ancestor)?.middleware)
          .filter((file) => file !== undefined)
        const handlers = await Promise.all(
          [...middleware, route.file].map(async (file, index) =>
            toHandlers(file, await this.import(file), index === middleware.length),
          ),
        )
        await dispatch(handlers.flat(), c, next)
      })
    }

    app.notFound(async (c) => {
      const visit = visitOf(c)
      const owner = this.owner(visit.dir, 'notFound')
      if (owner) {
        visit.dir = owner.dir
        const handler = defaultExport(await this.import(owner.file))
        if (isFunction<NotFoundHandler>(handler)) {
          return handler(c)
        }
      }
      return render(c, createElement('h1', {}, '404 Not Found'))
    })

    app.onError(async (error, c) => {
      const visit = visitOf(c)
      visit.isError = true
      if (!c.req.raw.signal.aborted) {
        // oxlint-disable-next-line no-console -- an error page alone would hide the stack from the developer
        console.error(error)
      }
      const owner = this.owner(visit.dir, 'error')
      if (owner) {
        visit.dir = owner.dir
        const handler = defaultExport(await this.import(owner.file))
        if (isFunction<ErrorHandler>(handler)) {
          return handler(error, c)
        }
      }
      return render(c, createElement(DefaultError, { error }))
    })
    return app
  }

  /**
   * Sends the request of a navigation to the Hono app. The answer is a redirect, or the page
   * that `visit.rendered` holds and the layout it is shown in.
   */
  private async answer(
    request: Request,
    visit: Visit,
    pathname: string,
  ): Promise<{ redirect: string | undefined; Layout: LayoutComponent }> {
    try {
      this.app ??= this.createApp()
      const res = await this.app.fetch(request)
      if (isRedirect(res)) {
        return { redirect: res.headers.get('location') ?? undefined, Layout: Passthrough }
      }
      if (!res.headers.has(RENDERED) || !visit.rendered) {
        throw new Error(`hono-client-router: ${pathname} did not answer with c.render()`)
      }
      return { redirect: undefined, Layout: await this.layout(visit.dir) }
    } catch (error) {
      // What Hono does not hand to `onError`: an `_error.tsx` or a
      // `_renderer.tsx` that failed itself, or something thrown that is not an Error.
      if (!request.signal.aborted) {
        // oxlint-disable-next-line no-console -- as in `onError`
        console.error(error)
      }
      // oxlint-disable-next-line no-param-reassign -- the visit is the record of the navigation: the page it ends on is written to it
      visit.rendered = {
        content: createElement(DefaultError, { error: toError(error) }),
        props: {},
      }
      // oxlint-disable-next-line no-param-reassign -- as above
      visit.isError = true
      return { redirect: undefined, Layout: Passthrough }
    }
  }

  /**
   * Goes where a redirect points: another site is loaded by the browser, a route replaces the
   * entry of the history. `'loop'` when the redirects do not end.
   */
  private follow(target: URL, origin: string): 'site' | 'route' | 'loop' {
    if (target.origin !== origin) {
      window.location.assign(target.href)
      return 'site'
    }
    this.redirects += 1
    if (this.redirects > 20) {
      return 'loop'
    }
    this.history.replace(`${target.pathname}${target.search}${target.hash}`)
    return 'route'
  }

  private async load(action: HistoryAction, renderError?: Error): Promise<void> {
    this.navigation += 1
    const id = this.navigation
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller
    const location = parseHref(this.history.location())
    this.store.set((state) => ({ ...state, status: 'loading' }))

    const parts = splitPath(location.pathname)
    const found = this.match(parts)
    const visit: Visit = {
      rendered: undefined,
      routePath: found?.route.path,
      params: found?.params ?? {},
      dir: found?.route.dir ?? this.nearestDir(parts),
      isError: false,
      renderError,
    }
    // In hash mode too, the request has the route as its path.
    const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin
    const request = new Request(new URL(location.href, origin), { signal: controller.signal })
    this.visits.set(request, visit)

    const { redirect, Layout } = await this.answer(request, visit, location.pathname)
    if (id !== this.navigation) {
      return
    }

    if (redirect !== undefined) {
      const followed = this.follow(new URL(redirect, request.url), origin)
      if (followed === 'route') {
        // The history has started the navigation to the target: this one ends with it.
        await this.current
        return
      }
      if (followed === 'site') {
        return
      }
      visit.rendered = {
        content: createElement(DefaultError, {
          error: new Error('hono-client-router: too many redirects'),
        }),
        props: {},
      }
      visit.isError = true
    }
    this.redirects = 0
    this.commit(
      {
        location,
        routePath: visit.routePath,
        params: visit.params,
      },
      visit.rendered ?? { content: undefined, props: {} },
      Layout,
      visit.isError,
    )

    if (action !== 'POP' && typeof window !== 'undefined') {
      // After the page is in the document.
      setTimeout(() => {
        scrollTo(location.hash)
      }, 0)
    }
  }

  private commit(
    match: Pick<RouterState, 'location' | 'routePath' | 'params'>,
    result: { content: Child; props: Record<string, unknown> },
    Layout: LayoutComponent,
    isError: boolean,
  ): void {
    this.views += 1
    const id = this.views
    this.store.set(() => ({
      status: 'idle',
      location: match.location,
      routePath: match.routePath,
      params: match.params,
      view: { id, content: result.content, props: result.props, Layout, isError },
    }))
    if (typeof document !== 'undefined') {
      document.title = typeof result.props.title === 'string' ? result.props.title : this.title
    }
  }

  /**
   * The layout of a directory: its `_renderer.tsx`, or that of the nearest
   * directory above that has one. A renderer wraps itself in the one above
   * with the `Layout` it receives. The component is the same for every page
   * of the directory, so layouts keep their state across navigations.
   */
  private async layout(dir: string): Promise<LayoutComponent> {
    const files = ancestors(dir)
      .map((ancestor) => this.dirs.get(ancestor)?.renderer)
      .filter((file) => file !== undefined)
    const modules = await Promise.all(files.map((file) => this.import(file)))
    let Layout = Passthrough
    let key = ''
    for (const [index, file] of files.entries()) {
      // Cached per level, so the layout of a directory above is the same
      // component whether or not a directory below adds its own.
      key += `${file}\n`
      Layout = this.layouts.get(key) ?? this.createLayout(file, modules[index], Layout)
      this.layouts.set(key, Layout)
    }
    return Layout
  }

  private createLayout(file: string, mod: unknown, Parent: LayoutComponent): LayoutComponent {
    const renderer = defaultExport(mod)
    if (!isFunction<LayoutComponent>(renderer)) {
      throw new Error(`hono-client-router: ${file} has no default export that is a renderer`)
    }
    return (own) => {
      const props = useContext(RenderPropsContext)
      return renderer({ ...props, ...own, Layout: Parent })
    }
  }
}

/** Creates the router of an app from its route files. `createClient()` calls it for you. */
export function createRouter(options: RouterOptions): Router {
  return new Router(options)
}
