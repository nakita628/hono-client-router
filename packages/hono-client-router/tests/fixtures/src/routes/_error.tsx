import type { ErrorHandler } from 'hono'
import { HTTPException } from 'hono/http-exception'

const handler: ErrorHandler = (error, c) =>
  c.render(
    <h1>
      Error{error instanceof HTTPException ? ` ${error.status}` : ''}: {error.message}
    </h1>,
  )

export default handler
