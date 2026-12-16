import honoClientRouter from 'hono-client-router/vite'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  // Turns the files of src/routes into routes, and generates the types of Link (src/routes.gen.d.ts).
  plugins: [honoClientRouter()],
})
