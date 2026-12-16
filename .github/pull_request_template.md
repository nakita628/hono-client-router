<!--
Title: `type(scope): summary` — imperative mood, no trailing period.

  type   feat | fix | perf | refactor | docs | test | build | ci | chore
  scope  router | link | history | vite | client | types | examples | docs | ci

  fix(router): keep the layout mounted when a redirect lands in the same directory
  feat(link): preload on touchstart
-->

## Why

<!-- The bug, the missing capability or the request behind this change. Link the issue: `Closes #123`. -->

## What

<!-- What changed, as someone writing routes with the package sees it. One to three sentences. -->

## Where

<!-- Scope: the router, `Link` and the hooks, the histories (path / hash), the Vite plugin, the types, the examples. Name what is deliberately left out. -->

## Who

<!-- Who notices: every user, users of hash routing or of one validator, contributors only. Breaking for anyone? -->

## When

<!-- Release impact: `none` | `patch` | `minor` | `major`, as the changeset says. -->

## How

<!--
The approach in a sentence, then the evidence: the test that covers it, or what you saw in
examples/basic and examples/hash. Tick only what you ran; paste the output of anything that failed.
-->

- [ ] `pnpm check`
- [ ] `pnpm build && pnpm typecheck && pnpm test`
- [ ] `pnpm changeset`, when the change reaches the published package
