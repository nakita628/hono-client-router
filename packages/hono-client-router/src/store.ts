import { useLayoutEffect, useRef, useState } from 'hono/jsx/dom'

/** A value with subscribers. */
export class Store<TState> {
  state: TState
  private readonly listeners = new Set<() => void>()

  constructor(state: TState) {
    this.state = state
  }

  get = () => this.state

  set(updater: (prev: TState) => TState) {
    const next = updater(this.state)
    if (next !== this.state) {
      this.state = next
      // A listener may unsubscribe while being notified: a Set can change while it is iterated.
      for (const listener of this.listeners) {
        listener()
      }
    }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}

/**
 * Selects a slice of a store and re-renders the component when the selection
 * changes. The subscription is a layout effect: `useEffect` of
 * `hono/jsx/dom` waits for the next frame, and can run twice without a
 * cleanup when the component is committed twice before that frame.
 */
export function useSelector<TState, TSelected>(
  store: Store<TState>,
  selector: (state: TState) => TSelected,
): TSelected {
  const [, rerender] = useState(0)
  const ref = useRef<{ selector: (state: TState) => TSelected; selected?: [TSelected] }>({
    selector,
  })
  const current = ref.current
  current.selector = selector

  const next = selector(store.get())
  if (!current.selected || !Object.is(current.selected[0], next)) {
    current.selected = [next]
  }

  useLayoutEffect(() => {
    const check = () => {
      const latest = ref.current
      if (!latest.selected || !Object.is(latest.selected[0], latest.selector(store.get()))) {
        rerender((version) => version + 1)
      }
    }
    const unsubscribe = store.subscribe(check)
    // The store may have changed between render and subscription.
    check()
    return unsubscribe
  }, [store])

  return current.selected[0]
}
