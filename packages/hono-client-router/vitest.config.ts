import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    dir: './tests',
    environment: 'happy-dom',
  },
  resolve: {
    alias: {
      // The fixture app imports the package by its name, like a real app.
      'hono-client-router/factory': fileURLToPath(new URL('./src/factory.ts', import.meta.url)),
      'hono-client-router/jsx-renderer': fileURLToPath(
        new URL('./src/jsx-renderer.ts', import.meta.url),
      ),
      'hono-client-router': fileURLToPath(new URL('./src/index.ts', import.meta.url)),
    },
  },
})
