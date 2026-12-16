import honoClientRouter from 'hono-client-router/vite'
import { defineConfig } from 'vite-plus'

// The lint of the repository. An app of your own does not need this line.
import { lint } from '../../packages/hono-client-router/lint/preset.ts'

export default defineConfig({
  lint,
  // Turns the files of src/routes into routes, and generates the types of Link (src/routes.gen.d.ts).
  plugins: [honoClientRouter()],
})
