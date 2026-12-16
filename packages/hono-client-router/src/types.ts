import type { Context } from 'hono'
import type { Child, FC } from 'hono/jsx/dom'

/**
 * The routes of the app. The Vite plugin fills it in from `src/routes`
 * (`src/routes.gen.d.ts`), which is what makes `Link` and the hooks typed.
 */
// oxlint-disable-next-line typescript/consistent-type-definitions, typescript/no-empty-object-type -- an interface, and an empty one: the generated declaration merges the routes into it
export interface Register {}

/**
 * The second argument of `c.render()`, which `_renderer.tsx` receives as
 * props. It is typed the way it is in Hono and HonoX, by extending
 * `ContextRenderer` of `hono`.
 */
type PropsForRenderer = [...Required<Parameters<Context['render']>>] extends [unknown, infer Props]
  ? Props
  : // oxlint-disable-next-line typescript/no-empty-object-type -- no props: `{}` adds nothing to the intersection it goes into
    {}

/** The component of `_renderer.tsx`. `Layout` is the renderer of the directory above. */
export type RendererComponent = FC<
  PropsForRenderer & {
    children?: Child
    Layout: FC<Partial<PropsForRenderer> & { children?: Child }>
  }
>

type ParamKey<S> = S extends `:${infer Name}{${string}`
  ? Name
  : S extends `:${infer Name}`
    ? Name
    : never
/** The names of the params of a route path: `'id'` for `/posts/:id`. */
export type ParamKeys<P> = P extends `${infer Head}/${infer Tail}`
  ? ParamKey<Head> | ParamKeys<Tail>
  : ParamKey<P>

// ---- navigation, typed by the registered routes ----

type RegisteredRoutes = Register extends { routes: infer Routes } ? Routes : Record<string, unknown>
/** The route paths of the app: `'/' | '/posts/:id' | ...`. Any string until the routes are registered. */
// oxlint-disable-next-line typescript/no-redundant-type-constituents -- until the routes are registered the keys are `string | number`
export type RoutePath = keyof RegisteredRoutes & string

// A route file exports the handlers `createRoute()` returns. Each carries
// the input of the validators before it, so the last one has them all.
// `any` in the positions that are not inferred: `unknown` there would not match a handler.
// oxlint-disable-next-line typescript/no-explicit-any
type HandlerInput<H> = H extends (c: Context<any, any, infer I>, next: any) => any ? I : never
// oxlint-disable-next-line typescript/no-explicit-any -- as above
type InputOf<Module> = Module extends { default: readonly [...any[], infer Last] }
  ? HandlerInput<Last>
  : never
type ModuleOf<P> = P extends keyof RegisteredRoutes ? RegisteredRoutes[P] : never
type QueryOf<I> = I extends { in: infer T } ? ('query' extends keyof T ? T : never) : never

// Hono types the input of a query as strings, because that is what a URL
// carries. A link writes numbers and booleans the same way, so it takes them too.
type Loose<V> =
  | V
  | (string extends V ? number | boolean : never)
  | (string[] extends V ? (string | number | boolean)[] : never)
type LooseQuery<Q> = { [K in keyof Q]: Loose<Q[K]> }

/** The `params` a link to the route takes. */
type ParamsInput<P> = string extends P
  ? Record<string, string | number>
  : { [K in ParamKeys<P>]: string | number }
/** `SearchInput` for the module of a route file (`typeof import('./routes/posts')`). */
export type RouteSearchInput<Module> = [QueryOf<InputOf<Module>>] extends [never]
  ? Record<string, unknown>
  : QueryOf<InputOf<Module>> extends infer T
    ? T extends { query: infer Q }
      ? LooseQuery<Q>
      : T extends { query?: infer Q }
        ? Partial<LooseQuery<Exclude<Q, undefined>>>
        : never
    : never
/** The `search` a link to the route takes: the input of the query validator of the route. */
export type SearchInput<P> = RouteSearchInput<ModuleOf<P>>

type RequiredKeys<T> = {
  // oxlint-disable-next-line typescript/no-empty-object-type -- `{}` is assignable to a type exactly when all its keys are optional
  [K in keyof T]-?: {} extends Pick<T, K> ? never : K
}[keyof T]
// Required when the route needs it, optional when it does not, and absent when it takes none.
type Option<Name extends string, T> = [keyof T] extends [never]
  ? { [K in Name]?: undefined }
  : [RequiredKeys<T>] extends [never]
    ? { [K in Name]?: T | undefined }
    : { [K in Name]: T }

/** What `Link`, `useNavigate()` and `href()` take: a route, and the params and search it needs. */
export type NavigateOptions<P extends RoutePath = RoutePath> = {
  /** The path of a route, as it is written in Hono: `/posts/:id`. */
  to: P
  /** Without the `#`. */
  hash?: string | undefined
  /** Replaces the current entry of the history instead of adding one. */
  replace?: boolean | undefined
} & Option<'params', ParamsInput<NoInfer<P>>> &
  // `to` alone decides the route; the rest is checked against it.
  Option<'search', SearchInput<NoInfer<P>>>
