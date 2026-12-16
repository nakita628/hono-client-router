import { vValidator } from '@hono/valibot-validator'
import { Link } from 'hono-client-router'
import { createRoute } from 'hono-client-router/factory'
import * as v from 'valibot'

import { fetchPosts } from '../../posts'

export default createRoute(
  // The param is validated too: /posts/abc answers 400, which _error.tsx shows.
  // c.req.valid('param') is the typed output; there is no hook for params.
  vValidator(
    'param',
    v.object({ id: v.pipe(v.string(), v.regex(/^\d+$/u, 'id must be a number')) }),
  ),
  async (c) => {
    const { id } = c.req.valid('param')
    const posts = await fetchPosts(c.req.raw.signal)
    const post = posts.find((item) => item.id === id)
    if (!post) return c.notFound()
    return c.render(
      <>
        <p>{post.body}</p>
        <small>id: {id}</small>
        <p>
          <Link to="/posts" search={{ page: 1 }}>
            ← Back to the list
          </Link>
        </p>
      </>,
      { title: post.title },
    )
  },
)
