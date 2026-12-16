# example-hash

An example of [Hono Client Router](https://github.com/nakita628/hono-client-router). The route is in the hash of the URL (`/#/posts/1`), so the build is static files that work on GitHub Pages as they are.

```bash
pnpm install
pnpm --filter hono-client-router build
pnpm --filter example-hash dev   # http://localhost:8788
```
