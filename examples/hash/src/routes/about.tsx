import { useNavigate } from 'hono-client-router'

// As in HonoX, a function as the default export is a route too.
export default function About() {
  const navigate = useNavigate()
  return (
    <>
      <h1>About</h1>
      <p>A SPA written the way HonoX is written. The route lives in the hash of the URL.</p>
      <button
        type="button"
        onClick={() => {
          void navigate({ to: '/posts/:id', params: { id: 4 } })
        }}
      >
        To the post about hono-client-router
      </button>
    </>
  )
}
