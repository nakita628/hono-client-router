import { ErrorBoundary, useContext, useLayoutEffect, useRef } from 'hono/jsx/dom'
import type { Child } from 'hono/jsx/dom'
import type { JSX } from 'hono/jsx/dom/jsx-runtime'

import { RenderPropsContext, RouterContext } from './context.js'
import { buildHref } from './path.js'
import type { HrefOptions } from './path.js'
import type { Location, Router, RouterState } from './router.js'
import { useSelector } from './store.js'
import type { NavigateOptions, RoutePath } from './types.js'

/** Renders the page of the router's location. `createClient()` renders it for you. */
export function RouterProvider({ router }: { router: Router }) {
  const view = useSelector(router.store, (state) => state.view)
  if (!view) {
    return null
  }
  const { Layout } = view
  return (
    <RouterContext.Provider value={router}>
      <RenderPropsContext.Provider value={view.props}>
        <Layout>
          {/* A new boundary for every page: an error of the last one must not hide this one. */}
          <ErrorBoundary
            key={view.id}
            fallbackRender={(error) =>
              view.isError ? (
                <div role="alert">
                  <h1>Internal Error</h1>
                  <pre>{error.message}</pre>
                </div>
              ) : null
            }
            onError={(error) => {
              void router.renderFailed(error, view.id)
            }}
          >
            {view.content}
          </ErrorBoundary>
        </Layout>
      </RenderPropsContext.Provider>
    </RouterContext.Provider>
  )
}

/** The router of the app, for what the other hooks do not cover: `router.preload()`, `router.state`. */
export function useRouter(): Router {
  const router = useContext(RouterContext)
  if (!router) {
    throw new Error(
      'hono-client-router: hooks and Link only work inside the app that createClient() renders',
    )
  }
  return router
}

/** The state of the router, or a part of it: `useRouterState((state) => state.status)`. */
export function useRouterState(): RouterState
export function useRouterState<T>(select: (state: RouterState) => T): T
export function useRouterState(select?: (state: RouterState) => unknown) {
  return useSelector(useRouter().store, select ?? ((state) => state))
}

/** The location of the page on screen. */
export function useLocation(): Location {
  return useRouterState((state) => state.location)
}

/**
 * Returns a function that navigates: `navigate({ to: '/posts/:id', params: { id: 1 } })`.
 * The options are those of `Link`, and typed the same way.
 */
export function useNavigate(): <const P extends RoutePath>(
  options: NavigateOptions<P>,
) => Promise<void> {
  const router = useRouter()
  return (options) => router.navigate(options, { replace: options.replace })
}

type AnchorProps = Omit<JSX.IntrinsicElements['a'], 'href' | 'children'>

/** The props of `Link`: navigation options, the attributes of an anchor, and how it preloads. */
export type LinkProps<P extends RoutePath = RoutePath> = NavigateOptions<P> &
  AnchorProps & {
    /**
     * When to import the files of the route ahead of the click: on hover
     * and focus, as soon as the link is rendered, or never. @default 'intent'
     */
    preload?: 'intent' | 'render' | false | undefined
    /** The class added while the link points at the page on screen or above it. @default 'active' */
    activeClass?: string | undefined
    children?: Child
  }

/** `Link` as its implementation sees it: the same props, without the types of the routes. */
type UntypedLinkProps = HrefOptions &
  // The attributes of the anchor that are passed on as they are.
  Record<string, unknown> & {
    replace?: boolean | undefined
    preload?: 'intent' | 'render' | false | undefined
    activeClass?: string | undefined
    children?: Child
    class?: string | undefined
    className?: string | undefined
    target?: string | undefined
    'aria-current'?: string | boolean | undefined
    onClick?: ((event: MouseEvent) => void) | undefined
    onMouseEnter?: ((event: MouseEvent) => void) | undefined
    onFocus?: ((event: FocusEvent) => void) | undefined
    onTouchStart?: ((event: TouchEvent) => void) | undefined
  }

/** The handler of the caller runs first, and can prevent what the link does. */
function compose<E extends Event>(user: ((event: E) => void) | undefined, own: (event: E) => void) {
  return (event: E) => {
    user?.(event)
    if (!event.defaultPrevented) {
      own(event)
    }
  }
}

const isBelow = (current: string, target: string) =>
  current === target || (target !== '/' && current.startsWith(`${target}/`))

/**
 * An anchor that navigates without loading a page. `to` is the path of a
 * route as Hono writes it; `params` and `search` are checked against it.
 *
 * ```tsx
 * <Link to="/posts/:id" params={{ id: post.id }} search={{ page: 2 }}>
 *   {post.title}
 * </Link>
 * ```
 */
export function Link<const P extends RoutePath>(props: LinkProps<P>): JSX.Element
export function Link(props: UntypedLinkProps) {
  const router = useRouter()
  const {
    to,
    params,
    search,
    hash,
    replace,
    preload = 'intent',
    activeClass = 'active',
    children,
    ...rest
  } = props
  const location = useLocation()
  const destination = router.buildHref({ to, params, search, hash })
  const pathname = destination.replace(/[?#].*$/u, '')
  const isActive = isBelow(location.pathname, pathname)
  const isCurrent = location.pathname === pathname

  const latest = useRef({ href: destination, replace })
  latest.current = { href: destination, replace }
  useLayoutEffect(() => {
    if (preload === 'render') {
      void router.preload(destination)
    }
  }, [router, preload, destination])

  const intent = () => {
    if (preload === 'intent') {
      void router.preload(latest.current.href)
    }
  }
  const className = [rest.class ?? rest.className, isActive && activeClass]
    .filter(Boolean)
    .join(' ')
  delete rest.className

  return (
    <a
      {...rest}
      href={router.createHref(destination)}
      class={className || undefined}
      aria-current={isCurrent ? 'page' : rest['aria-current']}
      onClick={compose(rest.onClick, (event: MouseEvent) => {
        const anchor = event.currentTarget
        const target =
          rest.target ?? (anchor instanceof Element ? anchor.getAttribute('target') : null)
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.altKey ||
          event.ctrlKey ||
          event.shiftKey ||
          (target !== null && target !== '' && target !== '_self') ||
          rest.download !== undefined
        ) {
          return
        }
        event.preventDefault()
        void router.navigate(latest.current.href, { replace: latest.current.replace })
      })}
      onMouseEnter={compose(rest.onMouseEnter, intent)}
      onFocus={compose(rest.onFocus, intent)}
      onTouchStart={compose(rest.onTouchStart, intent)}
    >
      {children}
    </a>
  )
}

/**
 * Checks navigation options against the routes and returns the location:
 * `href({ to: '/posts/:id', params: { id: 1 } })` is `/posts/1`. This is
 * the router's location; `router.createHref()` makes it an `href` attribute.
 */
export function href<const P extends RoutePath>(options: NavigateOptions<P>): string {
  return buildHref(options)
}
