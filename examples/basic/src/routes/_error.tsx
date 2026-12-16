import type { ErrorHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'

// Receives the errors thrown by handlers, and by pages while they render.
// The 400 of a validator arrives as an HTTPException that carries the response.
const handler: ErrorHandler = (error, c) =>
  c.render(<pre style={{ whiteSpace: 'pre-wrap' }}>{error.message}</pre>, {
    title: error instanceof HTTPException ? `Error ${error.status}` : 'Error',
  })

export default handler
