// The types are checked by `pnpm typecheck`: every `@ts-expect-error` here
// must be an error. The routes are those of tests/fixtures/src, registered
// by its generated routes.gen.d.ts.
import { effectValidator } from '@hono/effect-validator'
import { vValidator } from '@hono/valibot-validator'
import { zValidator } from '@hono/zod-validator'
import { Schema } from 'effect'
import { validator } from 'hono/validator'
import * as v from 'valibot'
import { describe, expectTypeOf, test } from 'vite-plus/test'
import { z } from 'zod'

import { createRoute } from '../src/factory.js'
import { Link, href, useNavigate } from '../src/index.js'
import type { RoutePath } from '../src/index.js'
import type { ParamKeys, RouteSearchInput, SearchInput } from '../src/types.js'

describe('types', () => {
  test('the routes are those of the files', () => {
    expectTypeOf<RoutePath>().toEqualTypeOf<
      | '/'
      | '/about'
      | '/broken'
      | '/dashboard'
      | '/files/:path{.+}'
      | '/old'
      | '/posts'
      | '/posts/:id'
    >()
  })

  test('params come from the path', () => {
    expectTypeOf<ParamKeys<'/posts/:id/comments/:commentId'>>().toEqualTypeOf<'id' | 'commentId'>()
    expectTypeOf<ParamKeys<'/files/:path{.+}'>>().toEqualTypeOf<'path'>()
    expectTypeOf<ParamKeys<'/about'>>().toEqualTypeOf<never>()
  })

  test('search comes from the validator of the route', () => {
    // z.coerce.number().default(1): optional in a link.
    expectTypeOf<SearchInput<'/posts'>>().toEqualTypeOf<{
      page?: string | string[] | number | boolean | (string | number | boolean)[] | undefined
    }>()
    expectTypeOf<SearchInput<'/about'>>().toEqualTypeOf<Record<string, unknown>>()
  })

  test('Link', () => {
    const check = () => (
      <>
        <Link to="/">home</Link>
        <Link to="/about" search={{ anything: 1 }} hash="team" class="x" target="_blank">
          about
        </Link>
        <Link to="/posts/:id" params={{ id: 1 }}>
          post
        </Link>
        <Link to="/posts/:id" params={{ id: '1' }} replace preload="render">
          post
        </Link>
        <Link to="/files/:path{.+}" params={{ path: 'a/b' }}>
          file
        </Link>
        <Link to="/posts" search={{ page: 2 }}>
          posts
        </Link>
        {/* @ts-expect-error unknown route */}
        <Link to="/nope">x</Link>
        {/* @ts-expect-error params are required */}
        <Link to="/posts/:id">x</Link>
        {/* @ts-expect-error wrong param name */}
        <Link to="/posts/:id" params={{ postId: 1 }}>
          x
        </Link>
        {/* @ts-expect-error the route has no params */}
        <Link to="/about" params={{ id: 1 }}>
          x
        </Link>
        <Link to="/posts">the schema has a default</Link>
        <Link to="/posts" search={{ page: '2' }}>
          a URL carries strings
        </Link>
        {/* @ts-expect-error not a key of the schema */}
        <Link to="/posts" search={{ pege: 2 }}>
          x
        </Link>
        {/* @ts-expect-error not something a URL carries */}
        <Link to="/posts" search={{ page: { n: 2 } }}>
          x
        </Link>
      </>
    )
    expectTypeOf(check).toBeFunction()
  })

  test('hooks and helpers', () => {
    const Check = () => {
      const navigate = useNavigate()
      void navigate({ to: '/posts/:id', params: { id: 2 } })
      void navigate({ to: '/posts', search: { page: 1 }, replace: true })
      // @ts-expect-error params are required
      void navigate({ to: '/posts/:id' })
      // @ts-expect-error unknown route
      void navigate({ to: '/nope' })

      href({ to: '/posts/:id', params: { id: 2 } })
      // @ts-expect-error wrong param name
      href({ to: '/posts/:id', params: { slug: 2 } })
    }
    expectTypeOf(Check).toBeFunction()
  })

  test('handlers are those of Hono', () => {
    createRoute(
      zValidator('query', z.object({ q: z.string() })),
      validator('param', (value) => ({ id: Number(value.id) })),
      (c) => {
        expectTypeOf(c.req.valid('query')).toEqualTypeOf<{ q: string }>()
        expectTypeOf(c.req.valid('param')).toEqualTypeOf<{ id: number }>()
        // As in HonoX: the handler does not know the path of its file.
        expectTypeOf(c.req.param('id')).toEqualTypeOf<string | undefined>()
        expectTypeOf(c.req.query('q')).toEqualTypeOf<string | undefined>()
        expectTypeOf(c.var.user).toEqualTypeOf<string>()
        expectTypeOf(c.req.raw.signal).toEqualTypeOf<AbortSignal>()
        // @ts-expect-error unknown prop of the renderer
        void c.render(<p />, { nope: 1 })
        // @ts-expect-error params are required
        href({ to: '/posts/:id' })
        return c.redirect(href({ to: '/posts/:id', params: { id: 1 } }))
      },
    )
  })

  test('every validator of Hono types the links', () => {
    // A route file is a module whose default export is what createRoute() returns.
    type In<Route> = RouteSearchInput<{ default: Route }>
    type Text = string | string[] | number | boolean | (string | number | boolean)[]

    const zod = createRoute(
      zValidator('query', z.object({ q: z.string(), page: z.coerce.number().optional() })),
      (c) => c.render(<p />),
    )
    expectTypeOf<In<typeof zod>>().toEqualTypeOf<{ q: Text; page?: Text | undefined }>()

    const valibot = createRoute(
      vValidator('query', v.object({ q: v.string(), tags: v.optional(v.array(v.string())) })),
      (c) => c.render(<p />),
    )
    expectTypeOf<In<typeof valibot>>().toEqualTypeOf<{
      q: string | number | boolean
      tags?: string[] | (string | number | boolean)[] | undefined
    }>()

    const effect = createRoute(
      effectValidator('query', Schema.Struct({ n: Schema.NumberFromString })),
      (c) => c.render(<p />),
    )
    expectTypeOf<In<typeof effect>>().toEqualTypeOf<{ readonly n: Text }>()

    // Without a validator, anything goes in.
    const none = createRoute((c) => c.render(<p />))
    expectTypeOf<In<typeof none>>().toEqualTypeOf<Record<string, unknown>>()
  })
})
