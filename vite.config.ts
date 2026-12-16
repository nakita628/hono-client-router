import { defineConfig } from 'vite-plus'

export default defineConfig({
  // The format, in one place: `vp fmt` and `vp check` read it from every workspace.
  // The lint is the preset of packages/hono-client-router/lint, which the package and the
  // examples put in their own vite.config.ts.
  fmt: {
    ignorePatterns: ['**/CHANGELOG.md', '**/routes.gen.d.ts', '.changeset/*.md'],
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortPackageJson: true,
    experimentalSortImports: {},
  },
})
