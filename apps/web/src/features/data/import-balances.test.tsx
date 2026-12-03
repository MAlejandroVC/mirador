import { configure, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '../../lib/i18n'
import { type FakeServer, renderApp, stubServer, unlockedVault } from '../../test-utils'

configure({ asyncUtilTimeout: 5000 })

describe('balances of new wallets on import', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    vi.spyOn(globalThis.navigator, 'language', 'get').mockReturnValue('es-MX')
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 15, 12) })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('WAL-05, IMP-03: each balance is named by its wallet, and a file with transfer IDs imports with its columns remembered', async () => {
    const user = userEvent.setup()
    const server: FakeServer = { signedIn: 'ana', records: [] }
    stubServer(server)
    renderApp('/settings/data', unlockedVault(server))
    await screen.findByRole('button', { name: /Import a file/ })

    const csv = [
      'Date,Type,Transfer ID,Wallet,Amount,Currency,Category',
      '2026-10-01,expense,,Card,-850.00,MXN,Groceries',
      '2026-10-02,transfer,t1,Savings,-500.00,MXN,',
      '2026-10-02,transfer,t1,Card,500.00,MXN,',
    ].join('\n')
    const input = document.querySelector('input[type="file"]')
    if (!(input instanceof HTMLInputElement)) throw new Error('No file input')
    await user.upload(input, new File([csv], 'made-up.csv', { type: 'text/csv' }))
    await user.click(await screen.findByRole('button', { name: 'Next' }))

    // The field is named by the wallet, and says what to type.
    const card = await screen.findByRole('textbox', { name: 'Card' })
    expect(card).toHaveAccessibleDescription('Owed today')
    const savings = screen.getByRole('textbox', { name: 'Savings' })
    expect(savings).toHaveAccessibleDescription('Balance today')
    await user.type(savings, '1000')

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(await screen.findByRole('button', { name: /Import \d+ transactions/ }))
    await waitFor(() => {
      const types = (server.records ?? []).map((record) => record.body.type)
      expect(types).toContain('importProfile')
      expect(types).toContain('transaction')
    })
  })
})
