import { Link, useRouterState } from 'hono-client-router'
import { jsxRenderer } from 'hono-client-router/jsx-renderer'

// The layout shared by every page. The second argument of c.render() arrives as props.
export default jsxRenderer(({ children, title }) => {
  const status = useRouterState((state) => state.status)
  return (
    <>
      <style>{'nav a.active { font-weight: bold }'}</style>
      <nav style={{ display: 'flex', gap: '1rem' }}>
        <Link to="/">Home</Link>
        <Link to="/posts">Posts</Link>
        <Link to="/about">About</Link>
        {status === 'loading' && <span>Loading...</span>}
      </nav>
      <hr />
      <main>
        {title !== undefined && <h1>{title}</h1>}
        {children}
      </main>
    </>
  )
})
