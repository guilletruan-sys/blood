import { useEffect, useState } from 'preact/hooks'
import { state } from './store'

// The service worker opens the app from the phone, so a new version arrives while the old one is on screen.
// If nothing was touched yet it takes its place at once. If not, it waits for the button.
let ready = false
let touched = false
let registration: ServiceWorkerRegistration | undefined
let checked = 0
const listeners = new Set<() => void>()

const quiet = () => !touched && !state.active && !state.draft && !document.querySelector('dialog[open]')

function arrived() {
  if (quiet()) return location.reload()
  ready = true
  for (const listener of listeners) listener()
}

function look() {
  if (document.hidden || Date.now() - checked < 60_000) return
  checked = Date.now()
  // Without a connection there is nothing new to find.
  registration?.update().catch(() => {})
}

export async function keepFresh() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const workers = navigator.serviceWorker
  let known = Boolean(workers.controller)
  workers.addEventListener('controllerchange', () => {
    // The first one is the installation, not a new version.
    if (known) arrived()
    known = true
  })
  for (const event of ['pointerdown', 'keydown']) addEventListener(event, () => void (touched = true), { capture: true, passive: true })
  // An installed app stays open for days, so it also looks when it comes back to the front.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) touched = false
    look()
  })
  addEventListener('focus', look)
  try {
    registration = await workers.register(`${import.meta.env.BASE_URL}sw.js`)
    checked = Date.now()
  } catch (error) {
    console.error('Sin modo offline', error)
  }
}

/** Asks for a new version now. It opens by itself when it has arrived. */
export async function checkNow(): Promise<string> {
  if (!registration) return 'Aquí la app no se guarda, así que siempre abre la última versión.'
  try {
    await registration.update()
  } catch {
    return 'No se ha podido comprobar. Mira si tienes conexión.'
  }
  if (!registration.installing && !registration.waiting && !ready) return 'Ya tienes la última versión.'
  touched = false
  if (ready) arrived()
  return 'Hay una versión nueva. Se abrirá en unos segundos.'
}

export function useReady() {
  const [, draw] = useState(0)
  useEffect(() => {
    const listener = () => draw((n) => n + 1)
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, [])
  return ready
}
