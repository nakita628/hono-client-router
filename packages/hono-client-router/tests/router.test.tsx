import { effectValidator } from '@hono/effect-validator'
import { vValidator } from '@hono/valibot-validator'
import { zValidator } from '@hono/zod-validator'
import { Schema } from 'effect'
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { logger } from 'hono/logger'
import { validator } from 'hono/validator'
import * as v from 'valibot'
import { beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { z } from 'zod'

import { createRoute } from '../src/factory.js'
import {
  Link,
  RouterProvider,
  createBrowserHistory,
  createHashHistory,
  createMemoryHistory,
  createRouter,
  href,
  useLocation,
  useNavigate,
  useRouterState,
} from '../src/index.js'
import type { RouterHistory } from '../src/index.js'
import { mount, waitFor } from './utils.js'

const routes = import.meta.glob('./fixtures/src/routes/**/*.{ts,tsx}')
const root = './fixtures/src/routes'

beforeEach(() => {
  document.body.innerHTML = ''
  document.title = ''
  window.history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

async function start(
  path: string,
  history: RouterHistory = createMemoryHistory({ initialEntries: [path] }),
) {
  const router = createRouter({ routes, root, history })
  const el = mount(<RouterProvider router={router} />)
  await router.start()
  return { router, el, h1: () => el.querySelector('h1')?.textContent }
}

describe('routes', () => {
  test('lists the routes of the directory', () => {
    const router = createRouter({ routes, root, history: createMemoryHistory() })
    expect(router.paths.toSorted()).toStrictEqual([
      '/',
      '/about',
      '/broken',
      '/dashboard',
      '/files/:path{.+}',
      '/old',
      '/posts',
      '/posts/:id',
    ])
  })

  test('renders the page inside the renderer, with the props of c.render()', async () => {
    const { el, h1 } = await start('/')
    expect(h1()).toBe('Home')
    expect(el.querySelector('#layout > header')?.textContent).toBe('Home')
    expect(document.title).toBe('Home')
  })

  test('a function is a route: the component of the page', async () => {
    const { el, h1 } = await start('/about')
    expect(h1()).toBe('About')
    expect(el.querySelector('h1')?.dataset.path).toBe('/about')
    expect(el.querySelector('header')?.textContent).toBe('untitled')
  })

  test('a page without a title gets the title of the document back', async () => {
    document.title = 'App'
    const { router } = await start('/')
    expect(document.title).toBe('Home')
    await router.navigate('/about')
    expect(document.title).toBe('App')
  })

  test('params, async handlers and catch-alls', async () => {
    const { h1, el, router } = await start('/posts/42')
    expect(h1()).toBe('Post 42')
    expect(el.querySelector('#param')?.textContent).toBe('42')
    expect(router.state.routePath).toBe('/posts/:id')
    await router.navigate('/files/a/b%20c.txt')
    await waitFor(() => expect(h1()).toBe('File a/b c.txt'))
  })

  test('a renderer nests inside the one above with Layout', async () => {
    const { el, router } = await start('/posts/1')
    expect(el.querySelector('#layout > main > #posts-layout > h1')?.textContent).toBe('Post 1')
    expect(el.querySelector('#layout > header')?.textContent).toBe('Post 1')
    await router.navigate('/about')
    expect(el.querySelector('#layout > main > h1')?.textContent).toBe('About')
    expect(el.querySelector('#posts-layout')).toBeNull()
  })

  test('layouts keep their DOM between the pages that share them', async () => {
    const { el, router } = await start('/')
    const layout = el.querySelector('#layout')
    await router.navigate('/about')
    expect(el.querySelector('#layout')).toBe(layout)
    await router.navigate('/posts/1')
    const posts = el.querySelector('#posts-layout')
    await router.navigate('/posts?page=2')
    expect(el.querySelector('#posts-layout')).toBe(posts)
  })

  test('zValidator: c.req.valid() gets the output of the schema', async () => {
    const { h1, el, router } = await start('/posts?page=3')
    expect(h1()).toBe('Posts page 3')
    expect(el.querySelector('#page')?.textContent).toBe('4')
    await router.navigate({ to: '/posts' })
    await waitFor(() => expect(h1()).toBe('Posts page 1'))
    el.querySelector<HTMLAnchorElement>('#more')!.click()
    await waitFor(() => expect(h1()).toBe('Posts page 2'))
    await router.navigate('/posts?page=-5')
    expect(h1()).toBe('Posts page 1')
    expect(router.state.location.search).toBe('?page=1')
  })

  test('c.redirect() replaces the entry', async () => {
    const history = createMemoryHistory({ initialEntries: ['/about'] })
    const { h1, router } = await start('/about', history)
    await router.navigate('/old')
    expect(h1()).toBe('Post 7')
    expect(history.location()).toBe('/posts/7')
    history.go(-1)
    await waitFor(() => expect(h1()).toBe('About'))
  })

  test('_middleware runs before the routes of its directory, and can answer', async () => {
    const { h1, router } = await start('/dashboard')
    expect(h1()).toBe('About')
    await router.navigate('/dashboard?token=secret')
    expect(h1()).toBe('Dashboard of hono')
  })

  test('_404 answers for unknown paths and for c.notFound()', async () => {
    const { h1, router } = await start('/nope')
    expect(h1()).toBe('Not found: /nope')
    expect(document.title).toBe('404')
    expect(router.state.routePath).toBeUndefined()
    await router.navigate('/posts/missing')
    expect(h1()).toBe('Not found: /posts/missing')
  })

  test('_error answers when a handler throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { h1 } = await start('/posts/boom')
    expect(h1()).toBe('Error: boom')
  })

  test('a query the validator rejects goes to _error as the HTTPException of its response', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { h1 } = await start('/posts?page=abc')
    expect(h1()).toMatch(/^Error 400: \{.*"success":false/u)
  })

  test('_error answers when the page throws while rendering', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { h1, router, el } = await start('/broken')
    await waitFor(() => expect(h1()).toBe('Error: render failed'))
    await router.navigate('/')
    await waitFor(() => expect(h1()).toBe('Home'))
    expect(el.querySelectorAll('h1')).toHaveLength(1)
  })

  test('built-in pages when there is no _404 and no _error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = createRouter({
      routes: {
        '/src/routes/index.tsx': { default: createRoute((c) => c.render(<h1>Home</h1>)) },
        '/src/routes/fail.tsx': () =>
          Promise.resolve({
            default: () => {
              throw new Error('nope')
            },
          }),
        '/src/routes/loop.tsx': { default: createRoute((c) => c.redirect('/loop')) },
        '/src/routes/empty.tsx': {},
      },
      history: createMemoryHistory(),
    })
    const el = mount(<RouterProvider router={router} />)
    await router.start()
    expect(el.textContent).toBe('Home')
    await router.navigate('/nowhere')
    expect(el.textContent).toBe('404 Not Found')
    await router.navigate('/fail')
    await waitFor(() => expect(el.textContent).toBe('Internal Errornope'))
    await router.navigate('/loop')
    expect(el.textContent).toBe('Internal Errorhono-client-router: too many redirects')
    await router.navigate('/empty')
    expect(el.textContent).toContain('has no default export')
  })

  test('a navigation that is overtaken does not render, and its signal is aborted', async () => {
    let signal: AbortSignal | undefined
    let release = () => {}
    const router = createRouter({
      routes: {
        '/src/routes/index.tsx': { default: () => <h1>Home</h1> },
        '/src/routes/slow.tsx': {
          default: createRoute(async (c) => {
            signal = c.req.raw.signal
            await new Promise<void>((resolve) => {
              release = resolve
            })
            return c.render(<h1>Slow</h1>)
          }),
        },
        '/src/routes/fast.tsx': { default: () => <h1>Fast</h1> },
      },
      history: createMemoryHistory(),
    })
    const el = mount(<RouterProvider router={router} />)
    await router.start()
    const slow = router.navigate('/slow')
    expect(router.state.status).toBe('loading')
    // The page on screen stays until the next one is ready.
    expect(el.textContent).toBe('Home')
    await waitFor(() => expect(signal).toBeDefined())
    await router.navigate('/fast')
    expect(signal?.aborted).toBe(true)
    release()
    await slow
    expect(el.textContent).toBe('Fast')
    expect(router.state.status).toBe('idle')
  })

  test("Hono's validators and middleware run as they are", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const lines: string[] = []
    let caught: unknown
    const page = (text: unknown) => <h1>{JSON.stringify(text)}</h1>
    const router = createRouter({
      routes: {
        '/src/routes/_error.tsx': {
          default: (error: Error, c: Context) => {
            caught = error
            return c.render(<h1>rejected</h1>)
          },
        },
        '/src/routes/_middleware.ts': {
          default: createRoute(
            logger((line) => {
              lines.push(line)
            }),
          ),
        },
        '/src/routes/zod/[id].tsx': {
          default: createRoute(
            zValidator('param', z.object({ id: z.coerce.number() })),
            zValidator('query', z.object({ tags: z.array(z.string()).optional() })),
            (c) => c.render(page([c.req.valid('param').id * 2, c.req.valid('query').tags])),
          ),
        },
        '/src/routes/valibot.tsx': {
          default: createRoute(
            vValidator('query', v.object({ q: v.pipe(v.string(), v.minLength(2)) })),
            (c) => c.render(page(c.req.valid('query').q.toUpperCase())),
          ),
        },
        '/src/routes/effect.tsx': {
          default: createRoute(
            effectValidator('query', Schema.Struct({ n: Schema.NumberFromString })),
            (c) => c.render(page(c.req.valid('query').n + 1)),
          ),
        },
        '/src/routes/plain.tsx': {
          default: createRoute(
            validator('query', (value, c) => {
              if (typeof value.q !== 'string') return c.text('q is required', 422)
              return { q: value.q }
            }),
            (c) => c.render(page(c.req.valid('query').q)),
          ),
        },
      },
      history: createMemoryHistory({ initialEntries: ['/zod/21?tags=a&tags=b'] }),
    })
    const el = mount(<RouterProvider router={router} />)
    await router.start()
    expect(el.textContent).toBe('[42,["a","b"]]')
    expect(lines[0]).toContain('GET /zod/21?tags=a&tags=b')

    await router.navigate('/valibot?q=hono')
    expect(el.textContent).toBe('"HONO"')
    await router.navigate('/effect?n=41')
    expect(el.textContent).toBe('42')
    await router.navigate('/plain?q=fire')
    expect(el.textContent).toBe('"fire"')

    for (const [path, status] of [
      ['/zod/x', 400],
      ['/valibot?q=h', 400],
      ['/effect?n=x', 400],
      ['/plain', 422],
    ] as const) {
      caught = undefined
      await router.navigate(path)
      expect(el.textContent).toBe('rejected')
      expect(caught instanceof HTTPException && caught.status).toBe(status)
    }
    expect(caught instanceof HTTPException && caught.message).toBe('q is required')
  })

  test('a hook of a validator can answer with a redirect', async () => {
    const router = createRouter({
      routes: {
        '/src/routes/index.tsx': {
          default: createRoute(
            zValidator('query', z.object({ page: z.coerce.number().min(1) }), (result, c) => {
              if (!result.success) return c.redirect('/?page=1')
            }),
            (c) => c.render(<h1>page {c.req.valid('query').page}</h1>),
          ),
        },
      },
      history: createMemoryHistory({ initialEntries: ['/?page=0'] }),
    })
    const el = mount(<RouterProvider router={router} />)
    await router.start()
    expect(el.textContent).toBe('page 1')
    expect(router.state.location.href).toBe('/?page=1')
  })
})

describe('Link and hooks', () => {
  test('Link builds the href, marks the active route, and navigates on click', async () => {
    const { el, h1, router } = await start('/')
    const links = () => [...el.querySelectorAll<HTMLAnchorElement>('nav a')]
    expect(links().map((a) => a.getAttribute('href'))).toStrictEqual([
      '/',
      '/posts?page=1',
      '/posts/1',
    ])
    expect(links().map((a) => a.className)).toStrictEqual(['active', '', ''])
    expect(links()[0]!.getAttribute('aria-current')).toBe('page')

    links()[2]!.click()
    await waitFor(() => expect(h1()).toBe('Post 1'))
    // `/posts` is above `/posts/1`; the root is only active at the root.
    expect(links().map((a) => a.className)).toStrictEqual(['', 'active', 'active'])
    expect(links()[1]!.getAttribute('aria-current')).toBeNull()

    el.querySelector<HTMLAnchorElement>('#next')!.click()
    await waitFor(() => expect(h1()).toBe('Post 2'))
    expect(router.state.location.pathname).toBe('/posts/2')
  })

  test('a click with a modifier key, or on a link with a target, is left to the browser', async () => {
    const { el, router } = await start('/')
    const navigate = vi.spyOn(router, 'navigate')
    const link = el.querySelector<HTMLAnchorElement>('nav a:last-child')!
    link.addEventListener('click', (event) => event.preventDefault())
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }))
    expect(navigate).not.toHaveBeenCalled()
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(navigate).toHaveBeenCalledOnce()
  })

  test('preload imports the files of the route on hover', async () => {
    const load = vi.fn<() => Promise<unknown>>(() =>
      Promise.resolve({ default: () => <h1>Lazy</h1> }),
    )
    const router = createRouter({
      routes: {
        '/src/routes/index.tsx': {
          // @ts-expect-error not a route of the fixture app, which is what the links are typed by
          default: () => <Link to="/lazy">go</Link>,
        },
        '/src/routes/lazy.tsx': load,
      },
      history: createMemoryHistory(),
    })
    const el = mount(<RouterProvider router={router} />)
    await router.start()
    expect(load).not.toHaveBeenCalled()
    el.querySelector('a')!.dispatchEvent(new MouseEvent('mouseenter'))
    expect(load).toHaveBeenCalledOnce()
    await router.navigate('/lazy')
    expect(load).toHaveBeenCalledOnce()
    expect(el.textContent).toBe('Lazy')
  })

  test('useNavigate and useRouterState', async () => {
    function Home() {
      const navigate = useNavigate()
      const status = useRouterState((state) => state.status)
      return (
        <button
          type="button"
          data-status={status}
          onClick={() => {
            void navigate({ to: '/about', hash: 'team', replace: true })
          }}
        >
          go
        </button>
      )
    }
    const history = createMemoryHistory()
    const router = createRouter({
      routes: {
        '/src/routes/index.tsx': { default: () => <Home /> },
        '/src/routes/about.tsx': {
          default: function About() {
            return <h1>About{useLocation().hash}</h1>
          },
        },
      },
      history,
    })
    const el = mount(<RouterProvider router={router} />)
    await router.start()
    expect(el.querySelector('button')?.dataset.status).toBe('idle')
    el.querySelector('button')!.click()
    await waitFor(() => expect(el.textContent).toBe('About#team'))
    history.go(-1)
    await Promise.resolve()
    expect(history.location()).toBe('/about#team')
  })

  test('href() builds a location', () => {
    expect(href({ to: '/posts/:id', params: { id: 3 }, hash: 'top' })).toBe('/posts/3#top')
    expect(href({ to: '/posts', search: { page: 2 } })).toBe('/posts?page=2')
  })
})

describe('histories', () => {
  test('hash: the route lives in the hash, whatever the path of the page', async () => {
    window.history.replaceState(null, '', '/repo/index.html?utm=1#/posts/5')
    const { h1, el, router } = await start('', createHashHistory())
    expect(h1()).toBe('Post 5')
    expect([...el.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))).toStrictEqual([
      '#/',
      '#/posts?page=1',
      '#/posts/1',
    ])
    await router.navigate({ to: '/posts', search: { page: 2 } })
    expect(h1()).toBe('Posts page 2')
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      '/repo/index.html?utm=1#/posts?page=2',
    )
    // The address bar, or a plain `<a href="#/about">`.
    window.history.pushState(null, '', '#/about')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await waitFor(() => expect(h1()).toBe('About'))
    router.dispose()
  })

  test('hash: an empty hash is the root', async () => {
    window.history.replaceState(null, '', '/repo/')
    const { h1, router } = await start('', createHashHistory())
    expect(h1()).toBe('Home')
    router.dispose()
  })

  test('browser: base is not part of the routes', async () => {
    window.history.replaceState(null, '', '/repo/posts/5')
    const { h1, el, router } = await start('', createBrowserHistory({ base: '/repo/' }))
    expect(h1()).toBe('Post 5')
    expect(el.querySelector('nav a:last-child')?.getAttribute('href')).toBe('/repo/posts/1')
    await router.navigate('/about')
    expect(window.location.pathname).toBe('/repo/about')
    router.dispose()
  })

  test('browser: a relative base of Vite means no base', async () => {
    window.history.replaceState(null, '', '/about')
    const { h1, router } = await start('', createBrowserHistory({ base: './' }))
    expect(h1()).toBe('About')
    router.dispose()
  })
})
