import { createContext } from 'hono/jsx/dom'

import type { Router } from './router.js'

export const RouterContext = createContext<Router | undefined>(undefined)
/** The props of the `c.render()` on screen, for the layouts. */
export const RenderPropsContext = createContext<Record<string, unknown>>({})
