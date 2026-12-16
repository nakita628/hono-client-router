import { Link } from 'hono-client-router'
import { jsxRenderer } from 'hono-client-router/jsx-renderer'

export default jsxRenderer(({ children, title }) => (
  <div id="layout">
    <nav>
      <Link to="/">Home</Link>
      <Link to="/posts" search={{ page: 1 }}>
        Posts
      </Link>
      <Link to="/posts/:id" params={{ id: 1 }}>
        Post 1
      </Link>
    </nav>
    <header>{title ?? 'untitled'}</header>
    <main>{children}</main>
  </div>
))
