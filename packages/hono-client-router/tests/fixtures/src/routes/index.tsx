import { createRoute } from 'hono-client-router/factory'

export default createRoute((c) => c.render(<h1>Home</h1>, { title: 'Home' }))
