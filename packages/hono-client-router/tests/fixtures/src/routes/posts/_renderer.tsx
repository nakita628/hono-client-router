import { jsxRenderer } from 'hono-client-router/jsx-renderer'

export default jsxRenderer(({ children, Layout }) => (
  <Layout>
    <section id="posts-layout">{children}</section>
  </Layout>
))
