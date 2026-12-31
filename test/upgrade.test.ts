import './setup'
import { expect, it } from 'vitest'
import { defaultDays } from '../src/routine'

it('gives the extra day once to a routine from before', async () => {
  const old = defaultDays().filter((d) => !d.extra)
  old[0].name = 'Mi lunes'
  localStorage.setItem('gimnasio.days', JSON.stringify(old))
  localStorage.setItem('gimnasio.prefs', JSON.stringify({ sex: 'female', careBack: true, sound: false, saved: '' }))
  const { state } = await import('../src/store')
  expect(state.days.map((d) => d.name)).toEqual(['Mi lunes', 'Día B', 'Día C', 'Día extra'])
  expect(JSON.parse(localStorage.getItem('gimnasio.days')!)).toHaveLength(4)
  expect(JSON.parse(localStorage.getItem('gimnasio.prefs')!)).toMatchObject({ sex: 'female', sound: false, extra: true })
})
