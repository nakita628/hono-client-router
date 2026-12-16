import { createRoute } from 'hono-client-router/factory'

export default createRoute((c) => c.render(<h1>File {c.req.param('path')}</h1>))
