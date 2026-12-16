import type { RendererComponent } from './types.js'

/**
 * Defines the layout of a directory in its `_renderer.tsx`, the way
 * `jsxRenderer` of `hono/jsx-renderer` does. The component receives the
 * page as `children`, and the props of `c.render()`.
 *
 * ```tsx
 * export default jsxRenderer(({ children, title }) => (
 *   <>
 *     <header>{title}</header>
 *     <main>{children}</main>
 *   </>
 * ))
 * ```
 *
 * The renderer of a directory replaces the one above it. To nest inside it
 * instead, wrap the content in `Layout`:
 *
 * ```tsx
 * export default jsxRenderer(({ children, Layout }) => (
 *   <Layout>
 *     <aside>...</aside>
 *     {children}
 *   </Layout>
 * ))
 * ```
 */
export function jsxRenderer(component: RendererComponent): RendererComponent {
  return component
}
