import { zValidator } from '@hono/zod-validator'
import { Link } from 'hono-client-router'
import { createRoute } from 'hono-client-router/factory'
import { z } from 'zod'

export default createRoute(
  zValidator('query', z.object({ page: z.coerce.number().int().default(1) })),
  (c) => {
    const { page } = c.req.valid('query')
    // A route that redirects to itself and links to itself: its type must not depend on itself.
    if (page < 1) {
      return c.redirect('/posts?page=1')
    }
    return c.render(
      <>
        <h1>Posts page {page}</h1>
        <p id="page">{page + 1}</p>
        <Link to="/posts" search={{ page: page + 1 }} id="more">
          More
        </Link>
      </>,
      { title: 'Posts' },
    )
  },
)
