# example-basic

An example of [Hono Client Router](https://github.com/nakita628/hono-client-router). The route is the path of the URL (`/posts/1`), so the server must answer every path with `index.html`.

```bash
pnpm install
pnpm --filter hono-client-router build
pnpm --filter example-basic dev   # http://localhost:8787
```
