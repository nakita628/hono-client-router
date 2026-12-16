import { describe, expect, test } from 'vite-plus/test'

import {
  buildPath,
  compareSegments,
  compilePath,
  matchSegments,
  parseHref,
  parseRouteFile,
  splitPath,
  stringifySearch,
} from '../src/path.js'

describe('parseRouteFile', () => {
  test.each([
    ['index.tsx', '/'],
    ['about.tsx', '/about'],
    ['posts/index.tsx', '/posts'],
    ['posts/[id].tsx', '/posts/:id'],
    ['posts/[id]/edit.ts', '/posts/:id/edit'],
    ['files/[...path].tsx', '/files/:path{.+}'],
    ['(auth)/dashboard.tsx', '/dashboard'],
  ])('%s is the route %s', (file, path) => {
    expect(parseRouteFile(file)).toMatchObject({ type: 'route', path })
  })

  test('special files belong to their directory', () => {
    expect(parseRouteFile('_renderer.tsx')).toStrictEqual({ type: 'renderer', dir: '' })
    expect(parseRouteFile('posts/_404.tsx')).toStrictEqual({ type: 'notFound', dir: 'posts' })
    expect(parseRouteFile('(auth)/_middleware.ts')).toStrictEqual({
      type: 'middleware',
      dir: '(auth)',
    })
    expect(parseRouteFile('_error.tsx')).toStrictEqual({ type: 'error', dir: '' })
  })

  test.each([
    '_helper.ts',
    '-components/button.tsx',
    'index.test.tsx',
    'types.d.ts',
    'style.css',
    '$island.tsx',
  ])('%s is not a route', (file) => {
    expect(parseRouteFile(file)).toBeUndefined()
  })
})

describe('matching', () => {
  const match = (path: string, pathname: string) =>
    matchSegments(compilePath(path), splitPath(pathname))

  test('params and catch-alls', () => {
    expect(match('/posts/:id', '/posts/1')).toStrictEqual({ id: '1' })
    expect(match('/posts/:id', '/posts/a%20b')).toStrictEqual({ id: 'a b' })
    expect(match('/posts/:id', '/posts')).toBeUndefined()
    expect(match('/posts/:id', '/posts/1/edit')).toBeUndefined()
    expect(match('/files/:path{.+}', '/files/a/b.txt')).toStrictEqual({ path: 'a/b.txt' })
    expect(match('/files/:path{.+}', '/files')).toBeUndefined()
    expect(match('/', '/')).toStrictEqual({})
  })

  test('a prefix match stops at the end of the route', () => {
    expect(matchSegments(compilePath('/posts'), splitPath('/posts/1/edit'), true)).toStrictEqual({})
    expect(matchSegments(compilePath('/users'), splitPath('/posts/1'), true)).toBeUndefined()
  })

  test('static segments come before params, and params before catch-alls', () => {
    const paths = ['/:slug{.+}', '/posts/:id', '/:slug', '/posts/new', '/', '/posts']
    const sorted = paths.toSorted((a, b) => compareSegments(compilePath(a), compilePath(b)))
    expect(sorted).toStrictEqual([
      '/',
      '/posts',
      '/posts/new',
      '/posts/:id',
      '/:slug',
      '/:slug{.+}',
    ])
  })
})

describe('building', () => {
  test('fills and encodes params', () => {
    expect(buildPath('/posts/:id', { id: 1 })).toBe('/posts/1')
    expect(buildPath('/posts/:id', { id: 'a b/c' })).toBe('/posts/a%20b%2Fc')
    expect(buildPath('/files/:path{.+}', { path: 'a b/c.txt' })).toBe('/files/a%20b/c.txt')
    expect(buildPath('/')).toBe('/')
    expect(() => buildPath('/posts/:id', {})).toThrow('"id"')
  })

  test('search params', () => {
    expect(
      stringifySearch({
        page: 2,
        q: 'ho no',
        tags: ['a', 'b'],
        none: undefined,
        nil: null,
        on: false,
      }),
    ).toBe('?page=2&q=ho+no&tags=a&tags=b&on=false')
    expect(stringifySearch({})).toBe('')
    expect(stringifySearch(undefined)).toBe('')
  })

  test('parseHref', () => {
    expect(parseHref('/posts/?page=2#top')).toStrictEqual({
      href: '/posts?page=2#top',
      pathname: '/posts',
      search: '?page=2',
      hash: '#top',
    })
    expect(parseHref('')).toMatchObject({ href: '/', pathname: '/' })
    expect(parseHref('/a#b?c')).toMatchObject({ pathname: '/a', search: '', hash: '#b?c' })
  })
})
