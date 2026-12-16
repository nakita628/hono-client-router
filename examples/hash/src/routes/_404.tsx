import type { NotFoundHandler } from 'hono'
import { Link } from 'hono-client-router'

const handler: NotFoundHandler = (c) =>
  c.render(
    <>
      <p>
        <code>{c.req.path}</code> was not found.
      </p>
      <Link to="/">Go home</Link>
    </>,
    { title: 'Not Found' },
  )

export default handler
