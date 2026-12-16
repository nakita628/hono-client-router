import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite-plus'

import { lint } from './lint/preset.ts'

export default defineConfig({
  lint,
  pack: {
    // One entry per `exports` of package.json.
    entry: {
      index: './src/index.ts',
      factory: './src/factory.ts',
      client: './src/client.tsx',
      'jsx-renderer': './src/jsx-renderer.ts',
      vite: './src/vite.ts',
    },
    dts: true,
    sourcemap: true,
    // tsdown defaults to `.mjs` / `.d.mts`; `exports` points at `.js` / `.d.ts`.
    outExtensions: () => ({ js: '.js', dts: '.d.ts' }),
    // Provided by the plugin in the app that imports `hono-client-router/client`.
    deps: { neverBundle: ['virtual:hono-client-router/routes'] },
  },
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
