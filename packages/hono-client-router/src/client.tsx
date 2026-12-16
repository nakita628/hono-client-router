// oxlint-disable-next-line typescript/triple-slash-reference -- the declaration of a virtual module is ambient: there is nothing to import from it
/// <reference path="./virtual.d.ts" />
import { render } from 'hono/jsx/dom'
// Provided by the Vite plugin (`hono-client-router/vite`).
import {
  base as viteBase,
  root as routesRoot,
  routes as files,
} from 'virtual:hono-client-router/routes'

import { RouterProvider } from './components.js'
import { createBrowserHistory, createHashHistory } from './history.js'
import type { RouterHistory } from './history.js'
import { createRouter } from './router.js'
import type { Router } from './router.js'

/** The options of `createClient()`. */
export type ClientOptions = {
  /**
   * Keeps the route in the hash of the URL (`/#/posts/1`), so that the app
   * can be served as static files without rewrites: GitHub Pages, or a
   * file opened from disk. @default false
   */
  hash?: boolean | undefined
  /** The element the app is rendered into, or its selector. @default '#root' */
  root?: HTMLElement | string | undefined
  /**
   * The path the app is served under, when the route is in the path
   * (`hash: false`). @default `base` of the Vite config
   */
  base?: string | undefined
  /** Takes the place of `hash` and `base`. */
  history?: RouterHistory | undefined
}

function findRoot(target: HTMLElement | string): HTMLElement {
  if (typeof target !== 'string') {
    return target
  }
  const root = document.querySelector<HTMLElement>(target)
  if (!root) {
    throw new Error(`hono-client-router: the element "${target}" does not exist`)
  }
  return root
}

/**
 * Starts the app: reads the routes of `src/routes` and renders the one of
 * the current location. Call it from `src/client.ts`, like `createClient`
 * of HonoX.
 */
export function createClient(options: ClientOptions = {}): Router {
  const root = findRoot(options.root ?? '#root')
  const router = createRouter({
    routes: files,
    root: routesRoot,
    history:
      options.history ??
      (options.hash === true
        ? createHashHistory()
        : createBrowserHistory({ base: options.base ?? viteBase })),
  })
  render(<RouterProvider router={router} />, root)
  void router.start()
  return router
}
