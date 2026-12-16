import type { Env } from 'hono'
import type { CreateHandlersInterface } from 'hono/factory'

/**
 * Defines the route of a file of `src/routes`. It is `createRoute` of
 * HonoX: the handlers are Hono's, `c` is Hono's `Context`, and whatever is
 * written as Hono middleware goes before the last handler.
 *
 * ```tsx
 * export default createRoute(
 *   vValidator('query', v.object({ page: v.optional(v.pipe(v.string(), v.transform(Number)), '1') })),
 *   async (c) => {
 *     const { page } = c.req.valid('query')
 *     return c.render(<Posts page={page} />, { title: 'Posts' })
 *   },
 * )
 * ```
 */
// Typed as `createFactory().createHandlers` of `hono/factory`, without
// importing it: that module brings the whole default `Hono` with it.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the function returns its arguments; only the type of Hono's interface says what they are
export const createRoute: CreateHandlersInterface<Env, string> = ((...handlers: unknown[]) =>
  handlers) as never
