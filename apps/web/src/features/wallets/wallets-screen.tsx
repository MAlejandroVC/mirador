import type { WalletPreset } from '@repo/api'
import { missingRates, netWorth, toCalendarDate, walletBalances } from '@repo/core'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AccountButton } from '../../components/shell'
import { Amount } from '../../components/ui/amount'
import { Button } from '../../components/ui/button'
import { EmptyState } from '../../components/ui/empty-state'
import { HeroCard } from '../../components/ui/hero-card'
import { IconTile } from '../../components/ui/icon-tile'
import { ArrowsDownUpIcon, BinocularsIcon, PlusIcon } from '../../components/ui/icons'
import { List, ListButtonRow, ListLinkRow, ListRow } from '../../components/ui/list'
import { Page } from '../../components/ui/page'
import { SegmentedControl } from '../../components/ui/segmented-control'
import { formatShare, useMoney } from '../../lib/format'
import { WalletReorderSheet } from './reorder-sheet'
import { balanceEntries, type LedgerWallet, useLedger } from './use-ledger'
import { presetLooks, walletIconComponents } from './wallet-look'
import { WalletSheet } from './wallet-sheet'
import { useBack } from '../../components/shell/back'
import { ViewSwitch } from '../analysis/view-switch'
import { WalletsAnalyzeView } from './analyze-view'

type View = 'wallets' | 'types'

export interface WalletsSearch {
  /** ANA-41: Wallets › Analyze; the list of wallets when left out. */
  view?: 'analyze'
}

// Epic 1: every wallet and its balance in one place, with net worth on top (WAL-20)
// and what I have and what I owe spread by wallet or by type (WAL-21), as drawn in
// docs/design-language.html. Analyze shows how they moved over the year (ANA-41).
export function WalletsScreen({ search = {} }: { search?: WalletsSearch }) {
  const { t } = useTranslation()
  // DL-CMP-06: opened from another screen, a tab's page can pop back to it too.
  const back = useBack()
  const navigate = useNavigate()
  const { data: ledger } = useLedger()
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState<View>('wallets')
  const [reordering, setReordering] = useState(false)
  const defaultCurrency = ledger?.defaultCurrency ?? 'USD'
  const money = useMoney(defaultCurrency)

  const add = () => {
    setAdding(true)
  }
  // The same key on both screens (empty and listed), so React keeps the sheet when the
  // first wallet turns one into the other, with the rate it may be asking for (SYS-04).
  const sheet = (
    <WalletSheet
      key="new-wallet"
      open={adding}
      mode={{ kind: 'new' }}
      defaultCurrency={defaultCurrency}
      onClose={() => {
        setAdding(false)
      }}
    />
  )

  if (!ledger) return <Page title={t('nav.wallets')} back={back} actions={<AccountButton />} />

  if (ledger.wallets.length === 0)
    return (
      <Page title={t('nav.wallets')} back={back} actions={<AccountButton />}>
        {/* DL-CMP-14, DL-VOC-02: a touch of whimsy where nothing is there yet. */}
        <EmptyState
          icon={BinocularsIcon}
          title={t('wallets.empty.title')}
          action={
            <Button className="mt-1 px-6" onClick={add}>
              {t('wallets.add')}
            </Button>
          }
        >
          {t('wallets.empty.body')}
        </EmptyState>
        {sheet}
      </Page>
    )

  const switcher = (
    <ViewSwitch
      value={search.view === 'analyze' ? 'analyze' : 'overview'}
      onChange={(view) => {
        void navigate({
          to: '/wallets',
          search: view === 'analyze' ? { view: 'analyze' } : {},
          replace: true,
        })
      }}
    />
  )
  if (search.view === 'analyze')
    return (
      <Page title={t('nav.wallets')} back={back} actions={<AccountButton />}>
        {switcher}
        <WalletsAnalyzeView ledger={ledger} />
      </Page>
    )

  const today = toCalendarDate(new Date())
  const balances = walletBalances(ledger.wallets, balanceEntries(ledger, today))
  const worth = netWorth(ledger.wallets, balances, defaultCurrency, ledger.rates, today)
  const missing = missingRates(ledger.wallets, defaultCurrency, ledger.rates, today)
  const amount = (wallet: LedgerWallet) => balances.get(wallet.id) ?? 0
  const shares = new Map(
    [...worth.haveSpread.byWallet, ...worth.oweSpread.byWallet].map((share) => [
      share.wallet.id,
      share.share,
    ]),
  )
  const have = ledger.wallets.filter((wallet) => amount(wallet) >= 0)
  const owe = ledger.wallets.filter((wallet) => amount(wallet) < 0)
  const total = (minor: number) => money.text({ minor, currency: defaultCurrency })

  // WAL-21: one row per wallet, with its part of what I have or what I owe.
  const walletRow = (wallet: LedgerWallet) => {
    const balance = { minor: amount(wallet), currency: wallet.currency }
    const share = shares.get(wallet.id)
    const noRate = share === undefined && wallet.inNetWorth
    const notes = [
      t(`wallets.presets.${wallet.preset}`),
      ...(share === undefined
        ? noRate
          ? []
          : [t('wallets.notInNetWorth')]
        : [formatShare(share, money.locale)]),
      // WAL-24: where new transactions start.
      ...(ledger.defaultWalletId === wallet.id && wallet.active ? [t('wallets.default')] : []),
      ...(wallet.active ? [] : [t('wallets.inactive')]),
    ]
    return (
      <ListLinkRow
        key={wallet.id}
        id={wallet.id}
        to="/wallets/$walletId"
        params={{ walletId: wallet.id }}
        leading={<IconTile icon={walletIconComponents[wallet.icon]} color={wallet.color} />}
        title={wallet.name}
        subtitle={
          <>
            {notes.join(' · ')}
            {/* SYS-04, DL-COL-05: a gentle caution on its own line, since none of this
                wallet's money counts in a total yet. */}
            {noRate && <span className="block text-warning">{t('wallets.noRate')}</span>}
          </>
        }
        trailing={<Amount parts={money.parts(balance)} label={money.text(balance)} />}
      />
    )
  }

  // WAL-21: the same, by type. Types aren't wallets, so their tiles are the app's own
  // `brand` (DL-COL-13).
  const presetRow = ({
    preset,
    total: minor,
    wallets,
    share,
  }: {
    preset: WalletPreset
    total: number
    wallets: number
    share: number
  }) => {
    const value = { minor, currency: defaultCurrency }
    return (
      <ListRow
        key={preset}
        leading={<IconTile icon={walletIconComponents[presetLooks[preset].icon]} />}
        title={t(`wallets.presets.${preset}`)}
        subtitle={`${t('wallets.count', { count: wallets })} · ${formatShare(share, money.locale)}`}
        trailing={<Amount parts={money.parts(value)} label={money.text(value)} />}
      />
    )
  }

  const context = [
    t('wallets.across', { count: worth.counted }),
    // SYS-04: never a quiet "Across 0 wallets" when wallets are left out.
    ...(missing.length > 0 ? [t('wallets.withoutRate', { count: missing.length })] : []),
    ...(worth.liquid > 0 ? [t('wallets.liquid', { amount: total(worth.liquid) })] : []),
  ].join(' · ')
  const net = { minor: worth.netWorth, currency: defaultCurrency }

  return (
    <Page title={t('nav.wallets')} back={back} actions={<AccountButton />}>
      {switcher}
      <HeroCard
        label={t('wallets.netWorth')}
        amount={<Amount parts={money.parts(net)} label={money.text(net)} size="hero" tone="hero" />}
        context={context}
      />
      <SegmentedControl<View>
        label={t('wallets.view')}
        options={[
          { value: 'wallets', label: t('wallets.views.wallets') },
          { value: 'types', label: t('wallets.views.types') },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'wallets' ? (
        <>
          {have.length > 0 && (
            <List label={t('wallets.have')} detail={total(worth.have)}>
              {have.map(walletRow)}
            </List>
          )}
          {owe.length > 0 && (
            <List label={t('wallets.owe')} detail={total(worth.owe)}>
              {owe.map(walletRow)}
            </List>
          )}
        </>
      ) : (
        <>
          {worth.haveSpread.byPreset.length > 0 && (
            <List label={t('wallets.have')} detail={total(worth.have)}>
              {worth.haveSpread.byPreset.map(presetRow)}
            </List>
          )}
          {worth.oweSpread.byPreset.length > 0 && (
            <List label={t('wallets.owe')} detail={total(worth.owe)}>
              {worth.oweSpread.byPreset.map(presetRow)}
            </List>
          )}
        </>
      )}
      <List>
        <ListButtonRow
          leading={<PlusIcon aria-hidden className="size-[1.375rem] text-brand" />}
          title={t('wallets.add')}
          onClick={add}
        />
        {ledger.wallets.length > 1 && (
          <ListButtonRow
            leading={<ArrowsDownUpIcon aria-hidden className="size-[1.375rem] text-brand" />}
            title={t('wallets.reorder.button')}
            onClick={() => {
              setReordering(true)
            }}
          />
        )}
      </List>
      {sheet}
      <WalletReorderSheet
        open={reordering}
        wallets={ledger.wallets}
        onClose={() => {
          setReordering(false)
        }}
      />
    </Page>
  )
}
