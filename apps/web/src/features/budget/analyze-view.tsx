import {
  addDays,
  budgeted,
  budgetPace,
  budgetTrends,
  committed,
  contributedIn,
  improvements,
  pace,
  type Period,
  shiftPeriod,
} from '@repo/core'
import { useNavigate } from '@tanstack/react-router'
import { useMemo } from 'react'
import { EmptyState } from '../../components/ui/empty-state'
import { ChartBarIcon } from '../../components/ui/icons'
import { List, ListLinkRow } from '../../components/ui/list'
import { HeroCard } from '../../components/ui/hero-card'
import { fullColor, softColor } from '../analysis/chart-colors'
import { TipMark } from '../analysis/chart-tip'
import { ColumnChart, PaceChart } from '../analysis/charts'
import { Card, QuestionTile, SectionLabel } from '../analysis/parts'
import { drillDown } from '../analysis/queries'
import { CategoryTile } from '../categories/category-tile'
import { type BudgetWords, useBudgetWords } from './budget-words'
import { lineLook, lineName } from './lines'
import { type Budget, monthOf, periodOf, planFor } from './use-budget'

/** BUD-79: how many months back Budget › Analyze looks. */
const lookback = 12

// ANA-41, BUD-79: Budget › Analyze, how the months with a budget went: how many kept to
// it, the budget against what was spent month by month, this month against the
// budget's pace (BUD-78), the lines that go over most often (BUD-77 opens each one),
// and what is coming and what could be cut (ANA-27, ANA-31). A month counts once it
// has ended, and only if it had a budget (BUD-74): a budget is a contract, so months
// never budgeted are never judged.
export function BudgetAnalyzeView({ budget }: { budget: Budget }) {
  const words = useBudgetWords(budget.context.currency, budget.today)
  const { t } = words
  const navigate = useNavigate()
  const current = budget.view.period
  const startDay = budget.settings.startDay

  const plans = useMemo(() => {
    const ended: ReturnType<typeof planFor>[] = []
    for (let step = lookback; step >= 1; step -= 1) {
      const start = shiftPeriod(current.start, 'month', -step, 0, startDay).start
      if (budgeted(monthOf(budget, start))) ended.push(planFor(budget, periodOf(budget, start)))
    }
    return ended
  }, [budget, current.start, startDay])
  const trends = budgetTrends(plans)
  const counted = trends.months.length
  const first = trends.months[0]

  // BUD-46: what went into the goals over the months counted.
  const span: Period | null = first
    ? { start: first.period.start, end: trends.months.at(-1)?.period.end ?? first.period.end }
    : null
  const toGoals = span
    ? budget.goals.reduce(
        (sum, goal) =>
          sum + contributedIn(goal, budget.contributions, budget.balances, span, budget.today),
        0,
      )
    : 0
  const average = (values: readonly number[]) =>
    values.length === 0
      ? 0
      : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)

  // BUD-78: this month, while it has a budget, against an even pace to the budget.
  const thisMonth = budgeted(budget.current) ? budget.month : null
  const entries = budget.entries.filter((entry) => !entry.excluded)
  const curve = pace(entries, budget.view)
  const budgetCurve = thisMonth ? budgetPace(thisMonth.target, curve.days) : []
  const gap = thisMonth
    ? (curve.current.at(-1) ?? 0) - (budgetCurve[curve.current.length - 1] ?? 0)
    : 0
  const paceLine = !thisMonth
    ? null
    : Math.abs(gap) <= thisMonth.target * 0.02
      ? t('analysis.pace.onBudget')
      : t(`analysis.pace.${gap < 0 ? 'under' : 'over'}Budget`, {
          amount: words.text(Math.abs(gap)),
        })

  if (counted === 0 && !thisMonth)
    return (
      // DL-CMP-14: what will show here, once a month with a budget ends.
      <EmptyState icon={ChartBarIcon} title={t('budget.analyze.empty.title')}>
        {t('budget.analyze.empty.body')}
      </EmptyState>
    )

  return (
    <>
      {counted > 0 ? (
        <HeroCard
          label={t('budget.analyze.hero.label')}
          amount={
            <span className="text-[2.5rem] leading-none font-bold tracking-[-0.02em]">
              {t('budget.analyze.hero.kept', { kept: trends.kept, count: counted })}
            </span>
          }
          context={
            trends.extra === 0
              ? t('budget.analyze.hero.onPlan')
              : t(`budget.analyze.hero.${trends.extra > 0 ? 'more' : 'less'}`, {
                  amount: words.text(Math.abs(trends.extra)),
                  month: first ? words.monthIn(first.period) : '',
                })
          }
        />
      ) : (
        <HeroCard
          label={t('budget.analyze.hero.label')}
          amount={
            <span className="text-[2.5rem] leading-none font-bold tracking-[-0.02em]">
              {t('budget.analyze.hero.firstMonth')}
            </span>
          }
          context={t('budget.analyze.hero.firstMonthLine')}
        />
      )}

      {counted > 0 && (
        // BUD-12, BUD-46: a usual month's left over, the one planned, and what the goals got.
        <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-surface px-4 py-3">
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-text-muted">{t('budget.analyze.strip.leftOver')}</dt>
            <dd>{words.amount(average(trends.months.map((month) => month.leftOver)))}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-text-muted">{t('budget.analyze.strip.planned')}</dt>
            <dd>{words.amount(average(trends.months.map((month) => month.planned)))}</dd>
          </div>
          {/* With no goals yet, what a month budgets on average instead. */}
          <div className="flex flex-col items-end gap-0.5">
            <dt className="text-xs text-text-muted">
              {t(
                budget.goals.length > 0
                  ? 'budget.analyze.strip.goals'
                  : 'budget.analyze.strip.budgeted',
              )}
            </dt>
            <dd>
              {words.amount(
                budget.goals.length > 0
                  ? toGoals
                  : average(trends.months.map((month) => month.target)),
              )}
            </dd>
          </div>
        </dl>
      )}

      {/* BUD-79: each month's budget, a tick, over what it spent; a month opens its list. */}
      {counted > 0 && (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[0.9375rem] font-semibold text-text">
              {t('budget.analyze.months.title')}
            </h2>
            <p className="text-[0.8125rem] text-text-muted">{keptLine(trends.months, words)}</p>
          </div>
          {/* A few months stay narrow columns in the middle rather than wide slabs. */}
          <div
            className="mx-auto w-full"
            style={{ maxWidth: `${String(trends.months.length * 4)}rem` }}
          >
            <ColumnChart
              height="h-32"
              columns={trends.months.map((month) => ({
                key: month.period.start,
                label: words.monthShort(month.period),
                value: month.spent,
                target: month.target,
                description: t('budget.analyze.months.column', {
                  month: words.monthIn(month.period),
                  spent: words.text(month.spent),
                  budget: words.text(month.target),
                }),
              }))}
              onSelect={(column) => {
                void navigate({
                  to: '/transactions',
                  search: drillDown({ start: column.key, end: column.key }, 'month'),
                })
              }}
              tip={(column) => {
                const month = trends.months.find((each) => each.period.start === column.key)
                return {
                  title: month ? words.monthTitle(month.period) : column.label,
                  rows: [
                    {
                      key: 'spent',
                      label: t('analysis.totals.spent'),
                      value: words.text(column.value),
                      mark: <TipMark kind="line" />,
                    },
                    {
                      key: 'budget',
                      label: t('analysis.pace.budget'),
                      value: words.text(column.target ?? 0),
                      mark: <TipMark kind="solid" />,
                    },
                  ],
                }
              }}
            />
          </div>
          <div aria-hidden className="flex gap-4 text-[0.75rem] text-text-muted">
            <span className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-[3px]"
                style={{ backgroundColor: softColor('brand') }}
              />
              {t('analysis.totals.spent')}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-text-muted" />
              {t('analysis.pace.budget')}
            </span>
          </div>
        </Card>
      )}

      {/* BUD-78: this month so far against the budget's straight pace. */}
      {thisMonth && (
        <Card className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[0.9375rem] font-semibold text-text">
              {t('budget.analyze.pace.title', { month: words.monthTitle(current) })}
            </h2>
            {paceLine && <p className="text-[0.8125rem] text-text-muted">{paceLine}</p>}
          </div>
          <PaceChart
            current={curve.current}
            usual={[]}
            budget={budgetCurve}
            days={curve.days}
            label={t('budget.analyze.pace.label', {
              spent: words.text(curve.current.at(-1) ?? 0),
              budget: words.text(thisMonth.target),
            })}
            dates={{
              start: words.date(current.start),
              end: words.date(current.end),
              today: t('dates.today'),
            }}
            tip={(day) => ({
              title: words.date(addDays(current.start, day)),
              rows: [
                ...(curve.current[day] === undefined
                  ? []
                  : [
                      {
                        key: 'spent',
                        label: t('analysis.totals.spent'),
                        value: words.text(curve.current[day] ?? 0),
                        mark: <TipMark kind="line" />,
                      },
                    ]),
                {
                  key: 'budget',
                  label: t('analysis.pace.budget'),
                  value: words.text(budgetCurve[day] ?? 0),
                  mark: <TipMark kind="solid" />,
                },
              ],
            })}
          />
        </Card>
      )}

      {/* BUD-79, BUD-77: the lines that went over most often; each opens its own page. */}
      {trends.lines.length > 0 && (
        <List label={t('budget.analyze.lines.title')}>
          {trends.lines.slice(0, 5).map((line) => {
            const { category, group, color } = lineLook(budget, line.key)
            return (
              <ListLinkRow
                key={line.key}
                to="/budget/line/$line"
                params={{ line: line.key }}
                leading={category ? <CategoryTile category={category} group={group} /> : null}
                title={lineName(budget, line.key)}
                subtitle={t('budget.analyze.lines.over', {
                  count: line.overCount,
                  months: counted,
                })}
                trailing={
                  // Kept months as filled dots in the line's color, months over as rings.
                  <span aria-hidden className="flex gap-[3px]">
                    {line.over.slice(-6).map((over, index) => (
                      <span
                        key={index}
                        className={`size-2 rounded-full ${over ? 'border-[1.5px] border-text-faint' : ''}`}
                        style={over ? undefined : { backgroundColor: fullColor(color) }}
                      />
                    ))}
                  </span>
                }
              />
            )
          })}
        </List>
      )}

      <SectionLabel>{t('analysis.tiles.title')}</SectionLabel>
      <Tiles budget={budget} words={words} />
    </>
  )
}

/** "Under budget every month but August", or how many months went over. */
function keptLine(
  months: readonly { period: Period; kept: boolean }[],
  words: BudgetWords,
): string {
  const { t } = words
  const over = months.filter((month) => !month.kept)
  if (over.length === 0) return t('budget.analyze.months.allKept')
  if (over.length === months.length) return t('budget.analyze.months.noneKept')
  if (over.length === 1 && over[0])
    return t('budget.analyze.months.allBut', { month: words.monthName(over[0].period) })
  return t('budget.analyze.months.some', { count: over.length, months: months.length })
}

/** ANA-27, ANA-31: what is already coming next month, and what could be cut. */
function Tiles({ budget, words }: { budget: Budget; words: BudgetWords }) {
  const { t } = words
  const { ledger } = budget
  const next = shiftPeriod(budget.view.period.start, 'month', 1, 0, budget.settings.startDay)
  const kept = new Set(
    ledger.wallets.filter((wallet) => wallet.inBudget).map((wallet) => wallet.id),
  )
  const coming = committed(
    ledger.transactions.filter(
      (transaction) => kept.has(transaction.walletId) && transaction.excludeFromBudget !== true,
    ),
    ledger.recurring.filter((recurring) => kept.has(recurring.walletId)),
    budget.context,
    budget.today,
    2,
  )[1]
  const cuts = improvements(budget.entries, budget.view, ledger.categories).slice(0, 3)
  const cut = cuts.reduce((sum, item) => sum + item.potential, 0)
  return (
    <div className="grid grid-cols-2 gap-3">
      <QuestionTile
        to="/budget/coming"
        question={t('analysis.tiles.coming.question')}
        answer={words.figure(coming?.total ?? 0)}
        detail={t('analysis.tiles.coming.detail', { month: words.monthName(next) })}
      />
      <QuestionTile
        to="/budget/cut"
        question={t('analysis.tiles.cut.question')}
        answer={cuts.length > 0 ? words.figure(cut) : '–'}
        detail={
          cuts.length > 0
            ? t('analysis.tiles.cut.detail', { count: cuts.length })
            : t('analysis.tiles.notYet')
        }
      />
    </div>
  )
}
