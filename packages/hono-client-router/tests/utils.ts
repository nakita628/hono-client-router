import type { Child } from 'hono/jsx/dom'
import { createRoot } from 'hono/jsx/dom/client'

const sleep = (ms = 0) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

/**
 * Calls `assertion` until it stops throwing, and returns what it returned.
 * `hono/jsx/dom` applies state changes a moment after they are made, so what
 * follows an event is waited for, not expected at once.
 */
export async function waitFor<Result>(
  assertion: () => Result | Promise<Result>,
  { timeout = 1000, interval = 5 }: { timeout?: number; interval?: number } = {},
): Promise<Result> {
  const start = Date.now()
  for (;;) {
    try {
      return await assertion()
    } catch (error) {
      if (Date.now() - start >= timeout) {
        throw error
      }
      await sleep(interval)
    }
  }
}

/** Renders into a new element of the page and returns that element. */
export const mount = (node: Child): HTMLElement => {
  const container = document.body.appendChild(document.createElement('div'))
  createRoot(container).render(node)
  return container
}
