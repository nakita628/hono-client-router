import { vValidator } from '@hono/valibot-validator'
import { Link } from 'hono-client-router'
import { createRoute } from 'hono-client-router/factory'
import * as v from 'valibot'

import { fetchPosts } from '../../posts'

const PER_PAGE = 2

export default createRoute(
  // Hono's validator, as it is. The `search` of Link is checked against the type of this schema.
  vValidator(
    'query',
    v.object({
      page: v.optional(v.pipe(v.string(), v.transform(Number), v.integer(), v.minValue(1)), '1'),
    }),
  ),
  async (c) => {
    const { page } = c.req.valid('query')
    const posts = await fetchPosts(c.req.raw.signal)
    const last = Math.ceil(posts.length / PER_PAGE)
    if (page > last) return c.redirect(`/posts?page=${last}`)
    return c.render(
      <>
        <ul>
          {posts.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((post) => (
            <li key={post.id}>
              <Link to="/posts/:id" params={{ id: post.id }}>
                {post.title}
              </Link>
            </li>
          ))}
        </ul>
        <p style={{ display: 'flex', gap: '1rem' }}>
          {page > 1 && (
            <Link to="/posts" search={{ page: page - 1 }}>
              ← Previous
            </Link>
          )}
          <span>
            {page} / {last}
          </span>
          {page < last && (
            <Link to="/posts" search={{ page: page + 1 }}>
              Next →
            </Link>
          )}
        </p>
        <small>{(performance.now() - c.var.startedAt).toFixed(1)} ms</small>
      </>,
      { title: 'Posts' },
    )
  },
)
