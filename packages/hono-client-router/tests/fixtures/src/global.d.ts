// The same declaration a HonoX app has.
import 'hono'

declare module 'hono' {
  interface ContextRenderer {
    (content: string | Promise<string>, props?: { title?: string }): Response | Promise<Response>
  }
  interface ContextVariableMap {
    user: string
  }
}
