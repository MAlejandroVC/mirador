import {
  addMonths,
  fractionDigits,
  netWorth,
  netWorthHistory,
  parseAmount,
  projection,
  shiftPeriod,
  toCalendarDate,
  walletBalances,
  walletHistory,
} from '@repo/core'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldNote, MoneyRow } from '../../components/ui/field-row'
import { IconTile } from '../../components/ui/icon-tile'
import { List, ListLinkRow } from '../../components/ui/list'
import { useMoney } from '../../lib/format'
import { amountTip } from '../analysis/chart-pointer'
import { TipMark } from '../analysis/chart-tip'
import { ColumnChart, LineChart, Sparkline } from '../analysis/charts'
import { Card } from '../analysis/parts'
import { usualLeftOver } from '../analysis/queries'
import { useAnalysis } from '../analysis/use-analysis'
import { useWords } from '../analysis/use-words'
import { HeroCard } from '../../components/ui/hero-card'
import { balanceEntries, type Ledger } from './use-ledger'
import { walletIconComponents } from './wallet-look'

/** ANA-16, WAL-26: how many months the trends look back, this one included. */
const months = 12

// ANA-41: Wallets › Analyze, how the money in the wallets moved over the last year:
// net worth month by month with what I have and what I owe (ANA-16), how each wallet
// moved (WAL-26), what I owe month by month, and where net worth heads at the usual
// left over (ANA-40). Everything comes from the transactions already logged.
export function WalletsAnalyzeView({ ledger }: { ledger: Ledger }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const analysis = useAnalysis()
  const today = toCalendarDate(new Date())
  const currency = ledger.defaultCurrency
  const words = useWords(currency, today)
  const money = useMoney(currency)
  const [targetText, setTargetText] = useState('')

  const context = { currency, rates: ledger.rates }
  const history = netWorthHistory(ledger.wallets, ledger.transactions, context, today, months)
  const balances = walletBalances(ledger.wallets, balanceEntries(ledger, today))
  const worth = netWorth(ledger.wallets, balances, currency, ledger.rates, today)
  const now = history.at(-1)?.netWorth ?? worth.netWorth
  // Twelve months back, or the first month there was money in a wallet, when later.
  const firstIndex = Math.max(
    0,
    history.findIndex((point) => point.have !== 0 || point.owe !== 0),
  )
  const first = history[firstIndex]
  const moved = first ? now - first.netWorth : 0
  const heroContext =
    !first || history.length - firstIndex < 2
      ? t('wallets.analyze.hero.new')
      : moved === 0
        ? t('wallets.analyze.hero.same', { month: words.monthLong(first.period) })
        : t(`wallets.analyze.hero.${moved > 0 ? 'more' : 'less'}`, {
            amount: words.text(Math.abs(moved)),
            month: words.monthLong(first.period),
          })
  const shown = history.slice(firstIndex)
  const lastPoint = shown.at(-1)
  const ups = shown.filter(
    (point, index) => index > 0 && point.netWorth > (shown[index - 1]?.netWorth ?? 0),
  ).length

  // WAL-26: every wallet in net worth, in the order the person keeps them (WAL-10).
  const moves = walletHistory(ledger.wallets, ledger.transactions, today, months)
  const byWallet = new Map(moves.map((move) => [move.walletId, move]))
  const rows = ledger.wallets.filter(
    (wallet) =>
      wallet.inNetWorth && (byWallet.get(wallet.id)?.balances ?? []).some((value) => value !== 0),
  )
  // Each wallet over the same months as the chart: from the first with money in one.
  const balancesOf = (walletId: string) =>
    (byWallet.get(walletId)?.balances ?? []).slice(firstIndex)
  const moveLine = (walletId: string, walletCurrency: string) => {
    const values = balancesOf(walletId)
    const change = (values.at(-1) ?? 0) - (values[0] ?? 0)
    const amount = money.text({ minor: Math.abs(change), currency: walletCurrency })
    if (change === 0) return t('wallets.analyze.moved.none')
    // A wallet that owes reads as what is owed, as people think of a card or a loan.
    if ((values.at(-1) ?? 0) < 0 || (values[0] ?? 0) < 0)
      return t(`wallets.analyze.moved.${change > 0 ? 'oweLess' : 'oweMore'}`, { amount })
    return t(`wallets.analyze.moved.${change > 0 ? 'up' : 'down'}`, { amount })
  }

  // What I owe month by month, as a positive amount (WAL-20).
  const owed = shown.map((point) => point.owe)
  const owing = owed.some((value) => value > 0)
  const oweChange = (owed.at(-1) ?? 0) - (owed[0] ?? 0)

  // ANA-40: where net worth heads at the usual left over, and when it reaches an amount.
  const leftOver = analysis ? usualLeftOver(analysis) : null
  const target = parseAmount(targetText, currency, words.locale)
  const ahead =
    leftOver === null
      ? null
      : projection(now, leftOver, 24, target && target > 0 ? target : undefined)

  const net = { minor: now, currency }
  return (
    <>
      <HeroCard
        label={t('wallets.netWorth')}
        amount={words.hero(net.minor)}
        context={heroContext}
      />

      {/* WAL-20, WAL-22: what I have, what I owe and the money available now. */}
      <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-surface px-4 py-3">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-text-muted">{t('wallets.have')}</dt>
          <dd>{words.amount(worth.have)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-text-muted">{t('wallets.owe')}</dt>
          <dd>{words.amount(worth.owe)}</dd>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <dt className="text-xs text-text-muted">{t('wallets.analyze.liquid')}</dt>
          <dd>{words.amount(worth.liquid)}</dd>
        </div>
      </dl>

      {/* ANA-16: net worth at each month's end, with what I had and owed. */}
      {shown.length > 1 && (
        <Card className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[0.9375rem] font-semibold text-text">
              {t('wallets.analyze.netWorth.title')}
            </h2>
            <p className="text-[0.8125rem] text-text-muted">
              {t('wallets.analyze.netWorth.ups', { count: ups, months: shown.length - 1 })}
            </p>
          </div>
          <LineChart
            label={t('analysis.trends.netWorthLabel')}
            lines={[{ values: shown.map((point) => point.netWorth), style: 'solid' }]}
            footer={
              <div aria-hidden className="flex justify-between text-[0.6875rem] text-text-muted">
                <span>{shown[0] ? words.monthShort(shown[0].period) : ''}</span>
                <span>{lastPoint ? words.monthShort(lastPoint.period) : ''}</span>
              </div>
            }
            tip={(index) => {
              const point = shown[index]
              if (!point) return null
              return {
                title: words.period(point.period, 'month'),
                rows: [
                  {
                    key: 'net',
                    label: t('wallets.netWorth'),
                    value: words.text(point.netWorth),
                    mark: <TipMark kind="line" />,
                  },
                  { key: 'have', label: t('wallets.have'), value: words.text(point.have) },
                  { key: 'owe', label: t('wallets.owe'), value: words.text(point.owe) },
                ],
              }
            }}
          />
        </Card>
      )}

      {/* WAL-26: how each wallet moved; a row opens the wallet. */}
      {rows.length > 0 && (
        <List label={t('wallets.analyze.moved.title')}>
          {rows.map((wallet) => (
            <ListLinkRow
              key={wallet.id}
              to="/wallets/$walletId"
              params={{ walletId: wallet.id }}
              leading={<IconTile icon={walletIconComponents[wallet.icon]} color={wallet.color} />}
              title={wallet.name}
              subtitle={moveLine(wallet.id, wallet.currency)}
              trailing={
                <span className="block w-20">
                  <Sparkline values={balancesOf(wallet.id)} color={wallet.color} />
                </span>
              }
            />
          ))}
        </List>
      )}

      {/* WAL-20, WAL-26: what I owe at each month's end; a month opens its transactions. */}
      {owing && (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[0.9375rem] font-semibold text-text">
              {t('wallets.analyze.owe.title')}
            </h2>
            <p className="text-[0.8125rem] text-text-muted">
              {oweChange === 0
                ? t('wallets.analyze.owe.same')
                : t(`wallets.analyze.owe.${oweChange < 0 ? 'less' : 'more'}`, {
                    amount: words.text(Math.abs(oweChange)),
                    month: shown[0] ? words.monthLong(shown[0].period) : '',
                  })}
            </p>
          </div>
          <ColumnChart
            columns={shown.map((point, index) => ({
              key: point.period.start,
              label: words.monthShort(point.period),
              value: point.owe,
              description: t('analysis.trends.monthValue', {
                month: words.period(point.period, 'month'),
                amount: words.text(point.owe),
              }),
              highlight: index === shown.length - 1,
            }))}
            onSelect={(column) => {
              void navigate({
                to: '/transactions',
                search: { date: column.key, scope: 'month' },
              })
            }}
            tip={(column) => {
              const point = shown.find((each) => each.period.start === column.key)
              return amountTip(
                point ? words.period(point.period, 'month') : column.label,
                words.text(column.value),
              )
            }}
          />
        </Card>
      )}

      {/* ANA-40: where net worth heads at the usual left over. */}
      <Card className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[0.9375rem] font-semibold text-text">
            {t('wallets.analyze.ahead.title')}
          </h2>
          <p className="text-[0.8125rem] text-text-muted">
            {ahead && leftOver !== null
              ? t('analysis.trends.projection', {
                  amount: words.text(ahead.points.at(-1) ?? now),
                  leftOver: words.text(leftOver),
                })
              : t('analysis.trends.projectionLater')}
          </p>
        </div>
        {ahead && (
          <LineChart
            label={t('analysis.trends.netWorthLabel')}
            lines={[
              {
                values: [...shown.map((point) => point.netWorth), ...Array<null>(24).fill(null)],
                style: 'solid',
              },
              {
                values: [...Array<null>(shown.length - 1).fill(null), ...ahead.points],
                style: 'dashed',
              },
            ]}
            tip={(index) => {
              // Past months show what net worth was; the months ahead, where it heads.
              const point = shown[index]
              if (point)
                return amountTip(words.period(point.period, 'month'), words.text(point.netWorth))
              const step = index - (shown.length - 1)
              const last = shown.at(-1)
              const value = ahead.points[step]
              if (!last || value === undefined) return null
              return {
                title: words.period(shiftPeriod(last.period.start, 'month', step), 'month'),
                rows: [
                  {
                    key: 'projected',
                    label: t('analysis.trends.projected'),
                    value: words.text(value),
                    mark: <TipMark kind="projection" />,
                  },
                ],
              }
            }}
          />
        )}
      </Card>
      {ahead && (
        // DL-CMP-09: the amount to reach, with what it means right under it.
        <div className="flex flex-col gap-1.5">
          <ul className="rounded-2xl bg-surface">
            <MoneyRow
              label={t('analysis.trends.target')}
              value={targetText}
              onChange={setTargetText}
              locale={words.locale}
              decimals={fractionDigits(currency)}
            />
          </ul>
          <FieldNote>
            {target && target > 0
              ? ahead.reachedIn === null
                ? t('analysis.trends.never')
                : ahead.reachedIn === 0
                  ? t('analysis.trends.already')
                  : t('analysis.trends.reachedIn', {
                      count: ahead.reachedIn,
                      month: words.period(
                        { start: addMonths(today, ahead.reachedIn, 1), end: today },
                        'month',
                      ),
                    })
              : t('analysis.trends.targetHint')}
          </FieldNote>
        </div>
      )}
    </>
  )
}
