import { href } from 'hono-client-router'
import { createRoute } from 'hono-client-router/factory'

export default createRoute((c) => c.redirect(href({ to: '/posts/:id', params: { id: 7 } })))
