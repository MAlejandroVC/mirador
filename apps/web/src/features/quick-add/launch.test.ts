import { describe, expect, it, vi } from 'vitest'
import { forgetQuickAddLaunch, noteQuickAddLaunch, readQuickAddLaunch } from './launch'

function memoryStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  }
}

describe('quick add from a link', () => {
  it('WID-12: notes the option, takes it out of the address and opens it only once', () => {
    const storage = memoryStorage()
    const history = { state: { key: 'a' }, replaceState: vi.fn() }
    noteQuickAddLaunch({ href: 'https://mirador.example/?add=manual#top' }, history, storage)

    expect(history.replaceState).toHaveBeenCalledWith({ key: 'a' }, '', '/#top')
    expect(readQuickAddLaunch(storage)).toBe('manual')
    forgetQuickAddLaunch(storage)
    expect(readQuickAddLaunch(storage)).toBeNull()
  })

  it('WID-12: keeps the rest of the address and accepts Quick scan', () => {
    const storage = memoryStorage()
    const history = { state: null, replaceState: vi.fn() }
    noteQuickAddLaunch({ href: 'https://mirador.example/wallets?add=scan&x=1' }, history, storage)

    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/wallets?x=1')
    expect(readQuickAddLaunch(storage)).toBe('scan')
  })

  it('WID-12: ignores an unknown option and leaves an address without one alone', () => {
    const storage = memoryStorage()
    const history = { state: null, replaceState: vi.fn() }
    noteQuickAddLaunch({ href: 'https://mirador.example/?add=everything' }, history, storage)
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/')
    expect(readQuickAddLaunch(storage)).toBeNull()

    history.replaceState.mockClear()
    noteQuickAddLaunch({ href: 'https://mirador.example/budget' }, history, storage)
    expect(history.replaceState).not.toHaveBeenCalled()
    expect(readQuickAddLaunch(storage)).toBeNull()
  })
})
