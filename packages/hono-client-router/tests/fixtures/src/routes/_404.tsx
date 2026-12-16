import type { NotFoundHandler } from 'hono'

const handler: NotFoundHandler = (c) => {
  c.status(404)
  return c.render(<h1>Not found: {c.req.path}</h1>, { title: '404' })
}

export default handler
