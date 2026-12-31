import { useEffect, useState } from 'preact/hooks'

const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)

/** The page the address asks for. While a transition starts, the one on screen is still the old one. */
export const asked = () => read()[0] ?? ''

export const go = (path: string) => void (location.hash = path)

/** Goes to a page that takes the place of this one, so that going back does not return here. */
export const goInstead = (path: string) => location.replace(`#${path}`)

export const back = (fallback: string) => (history.length > 1 ? history.back() : go(fallback))

export function useRoute() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const show = () => {
      setRoute(read())
      scrollTo(0, 0)
    }
    const change = () => {
      if (!document.startViewTransition || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return show()
      // The browser takes the second picture when the promise is done, so the page has to be drawn by then.
      const { ready, finished } = document.startViewTransition(() => {
        show()
        return new Promise<void>((done) => setTimeout(done))
      })
      // It is skipped when the phone turns or another page opens. The page itself changes anyway.
      ready.catch(() => {})
      finished.catch(() => {})
    }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])
  return route
}
