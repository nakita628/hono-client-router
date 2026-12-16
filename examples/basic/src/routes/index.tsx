import { createRoute } from 'hono-client-router/factory'
import { useState } from 'hono/jsx/dom'

function Counter() {
  const [count, setCount] = useState(0)
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      count: {count}
    </button>
  )
}

export default createRoute((c) => c.render(<Counter />, { title: 'Hono🔥 Client Router (basic)' }))
