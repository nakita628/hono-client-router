// The lint rules of this repository (an oxlint JS plugin; a rule is written as an ESLint rule is).
// What a glob in vite.config.ts cannot say — what the code itself must look like — is here.
//
// 1. What the package ships
//   custom/no-undeclared-dependency  `src` imports only what a consumer has installed: a
//                                    `dependency` or a `peerDependency` of package.json
//   custom/no-node-in-browser        every file of `src` but the Vite plugin runs in the browser:
//                                    no Node built-in and no `vite` there
//   custom/error-prefix              an error the package throws says where it comes from
//   custom/require-doc               what `src` exports is documented where it is declared
// 2. What a route file is (the files of `src/routes`, in the examples and in the test fixtures)
//   custom/route-default-export      a route file exports what its name says it is, as its default
//   custom/route-no-raw-anchor       a link inside the app is a `Link`, not an `<a href="/...">`
//   custom/route-request-valid       a handler reads its input through a validator
//
// Tests are exempt from the first group: they import what they test with.
import { builtinModules } from 'node:module'

import MANIFEST from '../packages/hono-client-router/package.json' with { type: 'json' }

const PACKAGE = MANIFEST.name
const PACKAGE_SRC = /(^|\/)packages\/hono-client-router\/src\//u
const ROUTES_DIR = /(^|\/)src\/routes\/(.+)$/u
const EXAMPLES = /(^|\/)examples\//u
const DECLARED = new Set([
  ...Object.keys(MANIFEST.dependencies ?? {}),
  ...Object.keys(MANIFEST.peerDependencies ?? {}),
])
const BUILTINS = new Set(builtinModules)
// The one file of `src` that runs in Node: the Vite plugin.
const NODE_FILE = /(^|\/)src\/vite\.ts$/u
// What the plugin hands to `hono-client-router/client`.
const VIRTUAL_PREFIX = 'virtual:'
const ERROR_PREFIX = `${PACKAGE}: `
// What each special file of a routes directory exports, and how it is written.
const SPECIAL_FILES = {
  _renderer: { factory: 'jsxRenderer', from: `${PACKAGE}/jsx-renderer` },
  _middleware: { factory: 'createRoute', from: `${PACKAGE}/factory` },
}
const RAW_REQUEST_READS = new Set(['query', 'queries', 'param'])

function filenameOf(context) {
  return (context.filename ?? context.getFilename?.() ?? '').replaceAll('\\', '/')
}

/** `hono/jsx/dom` is the package `hono`; `@hono/zod-validator/x` is `@hono/zod-validator`. */
function packageOf(specifier) {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

/** Calls `check` with the source of every import and re-export of the file. */
function importSources(check) {
  function visit(node) {
    if (node.source?.type === 'Literal' && typeof node.source.value === 'string') {
      check(node.source)
    }
  }
  return {
    ImportDeclaration: visit,
    ExportNamedDeclaration: visit,
    ExportAllDeclaration: visit,
    ImportExpression: visit,
  }
}

/**
 * What the router makes of a file of a routes directory, by its path from that directory:
 * `'route'`, the name of a special file, or `undefined` for a file the router ignores.
 * It follows `parseRouteFile` of packages/hono-client-router/src/path.ts.
 */
function routeFileKind(file) {
  const [, parent, name] = /^(.*?)([^/]+)\.(?:tsx?|jsx?)$/u.exec(file) ?? []
  if (parent === undefined || name === undefined || /\.(?:d|test|spec)$/u.test(name)) {
    return undefined
  }
  if (parent.split('/').some((part) => /^[_\-$]/u.test(part))) {
    return undefined
  }
  if (['_renderer', '_middleware', '_404', '_error'].includes(name)) {
    return name
  }
  return /^[_\-$]/u.test(name) ? undefined : 'route'
}

/** The text of a string literal or of a template without expressions; the start of one with them. */
function leadingText(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') {
    return node.value
  }
  if (node?.type === 'TemplateLiteral') {
    return node.quasis[0]?.value.cooked ?? ''
  }
  return undefined
}

// oxlint-disable-next-line import/no-default-export -- oxlint loads a JS plugin through its default export
export default {
  meta: { name: 'custom' },
  rules: {
    // =========================================================================
    // 1. What the package ships
    // =========================================================================

    // Purpose: make shipped code import only what is installed where the package is. oxlint has
    //          no `import/no-extraneous-dependencies`; without this a devDependency that reaches
    //          `src` passes every check here and fails at the consumer's first import.
    // NG:      import * as v from 'valibot'              // a devDependency, for the tests
    // NG:      import { readFile } from 'fs/promises'    // a Node built-in without `node:`
    // OK:      import { Hono } from 'hono/tiny'          // a peerDependency
    // OK:      import { routes } from 'virtual:hono-client-router/routes'
    'no-undeclared-dependency': {
      meta: { docs: { description: 'shipped code imports only declared dependencies' } },
      create(context) {
        if (!PACKAGE_SRC.test(filenameOf(context))) return {}
        return importSources((source) => {
          const specifier = source.value
          if (['.', '/', 'node:', VIRTUAL_PREFIX].some((prefix) => specifier.startsWith(prefix))) {
            return
          }
          const name = packageOf(specifier)
          if (DECLARED.has(name)) return
          context.report({
            node: source,
            message: BUILTINS.has(name)
              ? `Import the Node built-in as \`node:${specifier}\`.`
              : `\`${name}\` is not a \`dependency\` or \`peerDependency\` of package.json, so it is not installed where this package is. Declare it, or keep the import out of \`src\`.`,
          })
        })
      },
    },

    // Purpose: keep Node out of the code that runs in the browser. Everything in `src` but the
    //          Vite plugin is bundled into the app; a Node built-in there breaks the build of
    //          every app, and `vite` there puts the bundler into the bundle.
    // NG:      import { join } from 'node:path'          // in src/router.ts
    // NG:      import type { Plugin } from 'vite'        // in src/client.tsx
    // OK:      import { join } from 'node:path'          // in src/vite.ts
    'no-node-in-browser': {
      meta: { docs: { description: 'only the Vite plugin imports Node built-ins and vite' } },
      create(context) {
        const filename = filenameOf(context)
        if (!PACKAGE_SRC.test(filename) || NODE_FILE.test(filename)) return {}
        return importSources((source) => {
          const specifier = source.value
          const name = packageOf(specifier)
          if (!specifier.startsWith('node:') && !BUILTINS.has(name) && name !== 'vite') return
          context.report({
            node: source,
            message: `\`${specifier}\` does not exist in the browser, where this file runs. Only src/vite.ts, the Vite plugin, runs in Node.`,
          })
        })
      },
    },

    // Purpose: let the person who reads an error in the console of their app tell at once that
    //          it comes from this package, and not from Hono or from their own code.
    // NG:      throw new Error('Too many redirects')
    // OK:      throw new Error('hono-client-router: too many redirects')
    // OK:      throw new Error(String(error))            // the message of someone else's error
    'error-prefix': {
      meta: { docs: { description: 'errors of the package name the package' } },
      create(context) {
        if (!PACKAGE_SRC.test(filenameOf(context))) return {}
        return {
          NewExpression(node) {
            if (node.callee.type !== 'Identifier' || !/Error$/u.test(node.callee.name)) return
            const text = leadingText(node.arguments[0])
            if (text === undefined || text.startsWith(ERROR_PREFIX)) return
            context.report({
              node: node.arguments[0],
              message: `Start the message with \`${ERROR_PREFIX}\`, so that the error says where it comes from.`,
            })
          },
        }
      },
    },

    // Purpose: document what the package exports where it is declared. The comment is what an
    //          editor shows on hover, which is the documentation most people read.
    // NG:      export function createRouter(options: RouterOptions): Router { ... }
    // OK:      /** Creates the router of an app from its route files. */
    //          export function createRouter(options: RouterOptions): Router { ... }
    'require-doc': {
      meta: { docs: { description: 'exports of the package carry a doc comment' } },
      create(context) {
        if (!PACKAGE_SRC.test(filenameOf(context))) return {}
        const documented = new Set()
        function check(node, declaration) {
          // A re-export (`export { a } from './a.js'`) is documented where `a` is declared.
          if (!declaration) return
          // Line comments between the two (an `oxlint-disable-next-line`, a note for the
          // maintainer) do not separate a doc comment from what it documents.
          const before = context.sourceCode.text
            .slice(0, node.range[0])
            .replace(/(?:\n[ \t]*\/\/[^\n]*)+\s*$/u, '')
            .trimEnd()
          const name = declaration.id?.name ?? declaration.declarations?.[0]?.id?.name
          // The overloads of a function share the comment of the first.
          if (before.endsWith('*/') || documented.has(name)) {
            documented.add(name)
            return
          }
          context.report({
            node: declaration.id ?? declaration.declarations?.[0]?.id ?? node,
            message: `\`${name ?? 'default'}\` is exported without a doc comment. Say in a \`/** ... */\` what it is for.`,
          })
        }
        return {
          ExportNamedDeclaration(node) {
            check(node, node.declaration)
          },
          ExportDefaultDeclaration(node) {
            check(node, node.declaration)
          },
        }
      },
    },

    // =========================================================================
    // 2. What a route file is
    // =========================================================================

    // Purpose: find at lint time what the router only finds when the page is opened: "<file> has
    //          no default export that is a route". A special file is also written with the
    //          function that types it.
    // NG:      export function Page() { ... }                      // src/routes/about.tsx
    // NG:      export default ({ children }) => <main>{children}</main>   // _renderer.tsx
    // OK:      export default createRoute((c) => c.render(<h1>About</h1>))
    // OK:      export default function About() { ... }
    // OK:      export default jsxRenderer(({ children }) => <main>{children}</main>)
    'route-default-export': {
      meta: { docs: { description: 'a route file exports its route as the default export' } },
      create(context) {
        const kind = routeFileKind(ROUTES_DIR.exec(filenameOf(context))?.[2] ?? '')
        if (kind === undefined) return {}
        let found = false
        return {
          ExportDefaultDeclaration(node) {
            found = true
            const special = SPECIAL_FILES[kind]
            if (!special) return
            const { declaration } = node
            const isFactoryCall =
              declaration.type === 'CallExpression' &&
              declaration.callee.type === 'Identifier' &&
              declaration.callee.name === special.factory
            if (isFactoryCall) return
            context.report({
              node: declaration,
              message: `Write the default export of ${kind} as \`${special.factory}(...)\` of \`${special.from}\`: it gives the function its types.`,
            })
          },
          'Program:exit'(node) {
            if (found) return
            context.report({
              node,
              message:
                kind === 'route'
                  ? 'A file of the routes directory is a route: export it as the default export (`createRoute(...)` or a component). A file that is not a route starts with `_` or goes in a directory that starts with `-`.'
                  : `${kind} has no default export, so the router ignores what it declares.`,
            })
          },
        }
      },
    },

    // Purpose: keep navigation inside the app. A plain anchor to a route reloads the page when
    //          the route is in the path, and leaves the app when it is in the hash; `Link` does
    //          neither, and checks `to` against the routes.
    // NG:      <a href="/posts">Posts</a>
    // NG:      <a href="#/posts">Posts</a>
    // OK:      <Link to="/posts">Posts</Link>
    // OK:      <a href="https://hono.dev/">Hono</a>      // another site
    // OK:      <a href="#top">Top</a>                    // an element of the page
    'route-no-raw-anchor': {
      meta: { docs: { description: 'links inside the app are written with Link' } },
      create(context) {
        const filename = filenameOf(context)
        if (!EXAMPLES.test(filename) && !ROUTES_DIR.test(filename)) return {}
        return {
          JSXOpeningElement(node) {
            if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'a') return
            const href = node.attributes.find(
              (attribute) => attribute.type === 'JSXAttribute' && attribute.name.name === 'href',
            )
            const value =
              href?.value?.type === 'JSXExpressionContainer' ? href.value.expression : href?.value
            const text = leadingText(value)
            if (text === undefined || !/^(?:#?\/)(?!\/)/u.test(text)) return
            context.report({
              node: href,
              message: `\`${text}\` is a route of the app: write it as \`<Link to="...">\` of \`${PACKAGE}\`. A plain anchor reloads the page, or leaves the app in hash mode.`,
            })
          },
        }
      },
    },

    // Purpose: read the input of a handler through a validator. The value is then checked and
    //          typed, a bad URL reaches `_error.tsx` as a 400, and `Link` checks `params` and
    //          `search` against the same schema.
    // NG:      const page = Number(c.req.query('page') ?? 1)
    // NG:      const id = c.req.param('id')
    // OK:      const { page } = c.req.valid('query')     // after vValidator('query', ...)
    // OK:      const { id } = c.req.valid('param')       // after vValidator('param', ...)
    'route-request-valid': {
      meta: { docs: { description: 'handlers read their input with c.req.valid()' } },
      create(context) {
        const filename = filenameOf(context)
        if (!EXAMPLES.test(filename) || !ROUTES_DIR.test(filename)) return {}
        return {
          CallExpression(node) {
            const { callee } = node
            if (callee.type !== 'MemberExpression' || callee.computed) return
            if (!RAW_REQUEST_READS.has(callee.property.name)) return
            const request = callee.object
            const isRequest =
              request.type === 'MemberExpression' &&
              !request.computed &&
              request.property.name === 'req'
            if (!isRequest) return
            const target = callee.property.name === 'param' ? 'param' : 'query'
            context.report({
              node: callee.property,
              message: `Read the ${target} with \`c.req.valid('${target}')\`, after a validator of '${target}' in \`createRoute(...)\`. \`c.req.${callee.property.name}()\` returns what the URL carries, unchecked.`,
            })
          },
        }
      },
    },
  },
}
