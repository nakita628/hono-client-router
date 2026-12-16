import { useLocation } from 'hono-client-router'

// A function is a route too: the component of the page, which can use hooks.
export default function About() {
  const location = useLocation()
  return <h1 data-path={location.pathname}>About</h1>
}
