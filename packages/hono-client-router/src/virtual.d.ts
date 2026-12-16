declare module 'virtual:hono-client-router/routes' {
  /** The files of the routes directory, by their path from the root of the project. */
  export const routes: Record<string, () => Promise<unknown>>
  /** The routes directory, from the root of the project: `/src/routes`. */
  export const root: string
  /** `base` of the Vite config. */
  export const base: string
}
