import { createRoute } from 'hono-client-router/factory'

export default createRoute(async (c, next) => {
  if (c.req.query('token') !== 'secret') {
    return c.redirect('/about')
  }
  c.set('user', 'hono')
  await next()
})
