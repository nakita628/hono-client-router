import { createRoute } from 'hono-client-router/factory'

// Runs before the routes of this directory and of those below.
export default createRoute(async (c, next) => {
  c.set('startedAt', performance.now())
  await next()
})
