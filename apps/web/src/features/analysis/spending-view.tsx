import {
  addDays,
  breakdown,
  byWeekday,
  type CategoryChange,
  flexibilitySplit,
  incomeAndSpending,
  inProgress,
  pace,
  periodTotals,
  spendingSeries,
  usualSpending,
  whatChanged,
} from '@repo/core'
import { useNavigate } from '@tanstack/react-router'
import { HeroCard } from '../../components/ui/hero-card'
import { ListLinkRow } from '../../components/ui/list'
import { softColor, topParts } from './chart-colors'
import { amountTip, type TipRow } from './chart-pointer'
import { TipMark } from './chart-tip'
import { ColumnChart, PaceChart, StackedBar, Sparkline } from './charts'
import { changeSentence } from './sentences'
import { Card, QuestionTile, SectionLabel, SliceLink, Versus } from './parts'
import { useSliceLook } from './use-slice-look'
import { drillDown, lookbackRange, monthView, usualLeftOver } from './queries'
import type { Analysis } from './use-analysis'
import { flagThreshold, type Words } from './use-words'

// Epic 5 on Transactions › Analyze (ANA-41): how the period is going against the usual
// one (ANA-01, ANA-12, ANA-21), the months before it (ANA-11), where the money went
// (ANA-10, ANA-13), then a tile for each bigger question, which opens its screen; what
// changed most (ANA-26) leads them. How the budget is going lives on Budget › Analyze.
export function SpendingView({ analysis, words }: { analysis: Analysis; words: Words }) {
  const { t } = words
  const navigate = useNavigate()
  const { entries, view, today } = analysis
  const look = useSliceLook(analysis)
  const going = inProgress(view)
  const usual = usualSpending(entries, view)
  const totals = periodTotals(entries, view.period)
  const curve = pace(entries, view)
  // ANA-11: the months up to the one shown (or up to this one, for a week, quarter or
  // year), against the average of the months before it.
  const series = spendingSeries(entries, view.scope === 'month' ? view : monthView(analysis))
  const complete = series.slice(0, -1).map((point) => point.spent)
  const monthly =
    complete.length > 0 ? complete.reduce((sum, value) => sum + value, 0) / complete.length : null
  const groups = breakdown(entries, view.period, 'group')
  const flexibility = flexibilitySplit(entries, view.period)
  const flexibleTotal = flexibility.locked + flexibility.fixed + flexibility.flexible
  const periodName = words.period(view.period, view.scope)

  // DL-CMP-01: the hero says how the period compares with the usual one, in words.
  const difference = usual.usual === null ? null : usual.current - usual.usual
  const versus = words.versusUsual(usual.current, usual.usual)
  const heroContext =
    difference === null
      ? t('analysis.hero.noHistory')
      : versus?.text === t('analysis.usual.same') || difference === 0
        ? going
          ? t('analysis.hero.sameSoFar', { date: words.date(today) })
          : t('analysis.hero.same')
        : t(`analysis.hero.${difference < 0 ? 'less' : 'more'}${going ? 'SoFar' : ''}`, {
            amount: words.text(Math.abs(difference)),
            date: words.date(today),
          })

  return (
    <>
      <HeroCard
        label={
          going ? t('analysis.hero.spentSoFar') : t('analysis.hero.spentIn', { period: periodName })
        }
        amount={words.hero(usual.current)}
        context={heroContext}
      />

      {/* ANA-01: what came in, what is left and the share of income kept. */}
      <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-surface px-4 py-3">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-text-muted">{t('analysis.totals.income')}</dt>
          <dd>{words.amount(totals.income, 'moss')}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-text-muted">{t('analysis.totals.leftOver')}</dt>
          <dd>{words.amount(totals.leftOver)}</dd>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <dt className="text-xs text-text-muted">{t('analysis.totals.savingsRate')}</dt>
          <dd className="text-[0.9375rem] text-text tabular-nums">
            {totals.savingsRate === null ? '–' : words.share(Math.max(0, totals.savingsRate))}
          </dd>
        </div>
      </dl>

      {/* ANA-21: the period so far against the usual one. */}
      {curve.usual.length > 0 && (
        <Card className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[0.9375rem] font-semibold text-text">{t('analysis.pace.title')}</h2>
          </div>
          <PaceChart
            current={curve.current}
            usual={curve.usual}
            days={curve.days}
            label={t('analysis.pace.label', {
              spent: words.text(usual.current),
              usual: words.text(usual.usual ?? 0),
            })}
            dates={{
              start: words.date(view.period.start),
              end: words.date(view.period.end),
              ...(going ? { today: t('dates.today') } : {}),
            }}
            tip={(day) => ({
              title: words.date(addDays(view.period.start, day)),
              rows: (
                [
                  ['spent', periodName, curve.current[day], 'line'],
                  ['usual', t('analysis.pace.usual'), curve.usual[day], 'dashed'],
                ] as const
              ).flatMap(([key, label, value, mark]): TipRow[] =>
                value === undefined
                  ? []
                  : [{ key, label, value: words.text(value), mark: <TipMark kind={mark} /> }],
              ),
            })}
          />
          <div
            aria-hidden
            className="flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] text-text-muted"
          >
            <span className="flex items-center gap-1.5">
              <span className="h-[3px] w-4 rounded-full bg-brand" />
              {periodName}
            </span>
            {curve.usual.length > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="w-4 border-t-[1.5px] border-dashed border-text-faint" />
                {t('analysis.pace.usual')}
              </span>
            )}
          </div>
        </Card>
      )}

      {/* ANA-11: spending month by month, against its average; a month opens its list. */}
      {series.length > 1 && (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[0.9375rem] font-semibold text-text">
              {t('analysis.trends.spending')}
            </h2>
            {monthly !== null && (
              <p className="text-[0.8125rem] text-text-muted">
                {t('analysis.trends.average', { amount: words.text(Math.round(monthly)) })}
              </p>
            )}
          </div>
          <ColumnChart
            columns={series.map((point, index) => ({
              key: point.period.start,
              label: words.monthShort(point.period),
              value: point.spent,
              description: t('analysis.trends.monthValue', {
                month: words.period(point.period, 'month'),
                amount: words.text(point.spent),
              }),
              highlight: index === series.length - 1,
            }))}
            average={monthly}
            onSelect={(column) => {
              void navigate({
                to: '/transactions',
                search: drillDown({ start: column.key, end: column.key }, 'month'),
              })
            }}
            tip={(column) => {
              const point = series.find((each) => each.period.start === column.key)
              return amountTip(
                point ? words.period(point.period, 'month') : column.label,
                words.text(column.value),
              )
            }}
          />
        </Card>
      )}

      {/* ANA-10: by category group, with each one against its usual period. */}
      {groups.length > 0 && (
        <>
          <SectionLabel>{t('analysis.where.title')}</SectionLabel>
          <Card className="flex flex-col gap-1 px-0 pt-4 pb-0">
            <div className="px-4 pb-2">
              <StackedBar
                parts={topParts(
                  groups.map((group) => ({
                    key: group.key,
                    value: group.spent,
                    color: look('group', group.key).color,
                  })),
                )}
                tip={(part, share) =>
                  amountTip(
                    part.key === 'other' ? t('analysis.other') : look('group', part.key).name,
                    `${words.text(part.value)} · ${words.share(share)}`,
                  )
                }
              />
            </div>
            <ul>
              {groups.slice(0, 4).map((group) => {
                const groupLook = look('group', group.key)
                const groupUsual = usualSpending(
                  entries,
                  view,
                  (entry) => entry.groupId === group.key,
                )
                return (
                  <SliceLink
                    key={group.key}
                    by="group"
                    id={group.key}
                    leading={groupLook.leading}
                    title={groupLook.name}
                    subtitle={
                      <>
                        {words.share(group.share)}
                        {groupUsual.usual !== null && (
                          <>
                            {' · '}
                            <Versus
                              versus={words.versusUsual(groupUsual.current, groupUsual.usual)}
                            />
                          </>
                        )}
                      </>
                    }
                    trailing={words.amount(group.spent)}
                  />
                )
              })}
              <ListLinkRow to="/budget/where" title={t('analysis.where.all')} tone="brand" />
            </ul>
          </Card>
        </>
      )}

      {/* ANA-13: what could change and what can't, and the way to change which is which. */}
      {flexibleTotal > 0 && (
        <Card className="flex flex-col gap-3 px-0 pt-4 pb-0">
          <h2 className="px-4 text-[0.9375rem] font-semibold text-text">
            {t('analysis.flexibility.title')}
          </h2>
          <div className="px-4">
            <StackedBar
              parts={[
                { key: 'locked', value: flexibility.locked, color: 'brand', strength: 1 },
                { key: 'fixed', value: flexibility.fixed, color: 'brand', strength: 0.6 },
                { key: 'flexible', value: flexibility.flexible, color: 'brand', strength: 0.3 },
              ]}
              tip={(part, share) =>
                amountTip(
                  t(`categories.flexibility.${part.key as 'locked' | 'fixed' | 'flexible'}Plural`),
                  `${words.text(part.value)} · ${words.share(share)}`,
                )
              }
            />
          </div>
          <dl className="grid grid-cols-3 gap-2 px-4">
            {(['locked', 'fixed', 'flexible'] as const).map((kind, index) => (
              <div key={kind} className="flex min-w-0 flex-col gap-0.5">
                <dt className="flex items-center gap-1.5 text-xs text-text-muted">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: softColor('brand', [1, 0.6, 0.3][index]) }}
                  />
                  {t(`categories.flexibility.${kind}Plural`)}
                </dt>
                <dd className="flex flex-col">
                  {words.amount(flexibility[kind])}
                  <span className="text-[0.8125rem] text-text-muted">
                    {words.share(flexibility[kind] / flexibleTotal)}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <ul>
            <ListLinkRow
              to="/settings/needs-and-wants"
              title={t('analysis.flexibility.edit')}
              tone="brand"
            />
          </ul>
        </Card>
      )}

      <SectionLabel>{t('analysis.tiles.title')}</SectionLabel>
      <QuestionTiles analysis={analysis} words={words} />
    </>
  )
}

/** ANA-30: a rise past the threshold first; otherwise the largest change either way. */
function pickChange(changes: readonly CategoryChange[]) {
  return (
    changes.find((item) => item.flagged && item.difference > 0) ??
    changes.find((item) => item.usual > 0 || item.current > 0)
  )
}

/** The bigger questions about spending, each a tile with its short answer. */
function QuestionTiles({ analysis, words }: { analysis: Analysis; words: Words }) {
  const { t } = words
  const { entries, view } = analysis
  const look = useSliceLook(analysis)
  const range = lookbackRange(view)

  // ANA-22: the costliest day of the week.
  const days = byWeekday(entries, range)
  const average = days.reduce((sum, value) => sum + value, 0) / 7
  const busiest = days.indexOf(Math.max(...days))
  // ANA-25: what a usual month leaves over, and spending month by month.
  const leftOver = usualLeftOver(analysis)
  const flows = incomeAndSpending(entries, monthView(analysis))
  // ANA-26, ANA-30, ANA-33: the biggest change against a usual period.
  const top = pickChange(whatChanged(entries, view, flagThreshold))
  const plural = words.weekdays('long')

  return (
    <div className="grid grid-cols-2 gap-3">
      {/* The question that matters most spans both columns. */}
      <QuestionTile
        wide
        to="/budget/changes"
        question={t('analysis.changed.title')}
        answer={
          top ? (
            <span className="flex min-w-0 items-center gap-2.5">
              {look('category', top.categoryId).leading}
              <span className="truncate">{look('category', top.categoryId).name}</span>
            </span>
          ) : (
            '–'
          )
        }
        detail={top ? changeSentence(top, words) : t('analysis.tiles.notYet')}
      />
      <QuestionTile
        to="/budget/when"
        question={t('analysis.tiles.when.question')}
        answer={average > 0 ? t(`analysis.weekdaysPlural.${String(busiest)}`) : '–'}
        detail={
          average > 0
            ? t('analysis.tiles.when.detail', {
                times: new Intl.NumberFormat(words.locale, { maximumFractionDigits: 1 }).format(
                  (days[busiest] ?? 0) / average,
                ),
              })
            : t('analysis.tiles.notYet')
        }
        visual={
          average > 0 && (
            <span aria-hidden className="flex h-8 items-end gap-1">
              {days.map((value, day) => (
                <span
                  key={plural[day]}
                  className="flex-1 rounded-t-[3px]"
                  style={{
                    height: `${String(Math.max(8, (value / Math.max(1, ...days)) * 100))}%`,
                    backgroundColor: day === busiest ? 'var(--mirador-brand)' : softColor('brand'),
                  }}
                />
              ))}
            </span>
          )
        }
      />
      <QuestionTile
        to="/budget/trends"
        question={t('analysis.tiles.flows.question')}
        answer={leftOver === null ? '–' : words.figure(leftOver)}
        detail={leftOver === null ? t('analysis.tiles.notYet') : t('analysis.tiles.flows.detail')}
        visual={<Sparkline values={flows.points.map((point) => point.spent)} />}
      />
    </div>
  )
}
