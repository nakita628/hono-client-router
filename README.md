# Hono Client Router

**Hono Client Router** is file-based routing for [Hono](https://hono.dev/) SPAs (`hono/jsx/dom`), written the way [HonoX](https://github.com/honojs/honox) is written.

- The files of `src/routes` are the routes, and they run in the browser
- Handlers are Hono's: `c` is Hono's `Context`, and Hono's validators and middleware run as they are
- `to` / `params` / `search` of `Link` are typed from the route files and their validators
- Hash routing (`/#/posts/1`) with one option, for GitHub Pages and any static hosting

## Quick Start

```bash
npm install hono-client-router hono
```

```ts
// vite.config.ts
import honoClientRouter from 'hono-client-router/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [honoClientRouter()],
})
```

```html
<!-- index.html -->
<div id="root"></div>
<script type="module" src="/src/client.ts"></script>
```

```ts
// src/client.ts
import { createClient } from 'hono-client-router/client'

createClient() // createClient({ hash: true }) keeps the route in the hash
```

```tsx
// src/routes/_renderer.tsx
import { Link } from 'hono-client-router'
import { jsxRenderer } from 'hono-client-router/jsx-renderer'

export default jsxRenderer(({ children }) => (
  <>
    <nav>
      <Link to="/">Home</Link>
      <Link to="/posts/:id" params={{ id: 1 }}>
        Post 1
      </Link>
    </nav>
    {children}
  </>
))
```

```tsx
// src/routes/posts/[id].tsx
import { vValidator } from '@hono/valibot-validator'
import { createRoute } from 'hono-client-router/factory'
import * as v from 'valibot'

export default createRoute(
  vValidator('param', v.object({ id: v.pipe(v.string(), v.regex(/^\d+$/u)) })),
  (c) => {
    const { id } = c.req.valid('param')
    return c.render(<h1>Post {id}</h1>)
  },
)
```

`tsconfig.json` needs `"jsx": "react-jsx"` and `"jsxImportSource": "hono/jsx/dom"`, and must include `src`.

## Routes

| File in `src/routes`      | Route                                   |
| ------------------------- | --------------------------------------- |
| `index.tsx`               | `/`                                     |
| `posts/[id].tsx`          | `/posts/:id`                            |
| `files/[...path].tsx`     | `/files/:path{.+}`                      |
| `(group)/dashboard.tsx`   | `/dashboard`                            |
| `_renderer.tsx`           | The layout of the directory             |
| `_middleware.ts`          | Runs before the routes of the directory |
| `_404.tsx` / `_error.tsx` | The not found and error pages           |

## Examples

- [basic](https://github.com/nakita628/hono-client-router/tree/main/examples/basic) — the route in the path (`/posts/1`)
- [hash](https://github.com/nakita628/hono-client-router/tree/main/examples/hash) — the route in the hash (`/#/posts/1`)

## License

Distributed under the MIT License. See [LICENSE](https://github.com/nakita628/hono-client-router?tab=MIT-1-ov-file) for more information.
