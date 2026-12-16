import honoClientRouter from 'hono-client-router/vite'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  // Relative, so the build works as it is under https://<user>.github.io/<repo>/ on
  // GitHub Pages (the route goes into the hash of the URL, so the path never changes).
  base: './',
  // Turns the files of src/routes into routes, and generates the types of Link (src/routes.gen.d.ts).
  plugins: [honoClientRouter()],
})
