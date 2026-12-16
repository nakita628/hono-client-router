# Changesets

A pull request that changes what `hono-client-router` publishes adds a changeset: a file here that names the bump (`patch`, `minor` or `major`) and says, in a sentence for the changelog, what changed for the people who use the package.

```bash
pnpm changeset
```

A change to the examples, the tests, the documentation or the CI needs none.

On `main`, the Release workflow gathers the changesets into one "Version Packages" pull request, which bumps the version and writes `CHANGELOG.md`. Merging it publishes the package to npm.
