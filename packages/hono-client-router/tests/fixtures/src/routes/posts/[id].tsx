import { Link, useRouterState } from 'hono-client-router'
import { createRoute } from 'hono-client-router/factory'

function Id() {
  return <span id="param">{useRouterState((state) => state.params.id)}</span>
}

export default createRoute(async (c) => {
  const id = c.req.param('id')
  await Promise.resolve()
  if (id === 'missing') {
    return c.notFound()
  }
  if (id === 'boom') {
    throw new Error('boom')
  }
  return c.render(
    <>
      <h1>Post {id}</h1>
      <Id />
      {/* A link to the route of this very file. */}
      <Link to="/posts/:id" params={{ id: Number(id) + 1 }} id="next">
        Next
      </Link>
    </>,
    { title: `Post ${id}` },
  )
})
