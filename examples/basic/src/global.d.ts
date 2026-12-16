// The same declaration as in a HonoX app: the types of the second argument of c.render()
// (the props _renderer.tsx receives) and of c.var.
import 'hono'

declare module 'hono' {
  interface ContextRenderer {
    (content: string | Promise<string>, props?: { title?: string }): Response | Promise<Response>
  }
  interface ContextVariableMap {
    startedAt: number
  }
}
