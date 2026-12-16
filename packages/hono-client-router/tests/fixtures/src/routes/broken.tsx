import { createRoute } from 'hono-client-router/factory'

function Broken(): never {
  throw new Error('render failed')
}

export default createRoute((c) => c.render(<Broken />))
