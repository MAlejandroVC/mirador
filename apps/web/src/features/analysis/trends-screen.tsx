import { incomeAndSpending, incomeSources } from '@repo/core'
import { useTranslation } from 'react-i18next'
import { ChartLineUpIcon } from '../../components/ui/icons'
import { CategoryTile } from '../categories/category-tile'
import { TipMark } from './chart-tip'
import { LineChart } from './charts'
import { DetailPage } from './detail-page'
import { Card, FigureRow, SectionLabel } from './parts'
import { monthView } from './queries'
import type { Analysis } from './use-analysis'
import { useWords } from './use-words'

// ANA-25, ANA-15: income against spending month by month (lifestyle creep), and where
// income comes from. Spending by month sits on Transactions › Analyze itself, and net
// worth on Wallets › Analyze (ANA-41).
export function TrendsScreen() {
  const { t } = useTranslation()
  return (
    <DetailPage
      title={t('analysis.trends.title')}
      description={t('analysis.trends.description')}
      icon={ChartLineUpIcon}
    >
      {(analysis) => <Trends analysis={analysis} />}
    </DetailPage>
  )
}

function Trends({ analysis }: { analysis: Analysis }) {
  const words = useWords(analysis.context.currency, analysis.today)
  const { t } = words
  const { entries, lookups } = analysis
  const month = monthView(analysis)

  const flows = incomeAndSpending(entries, month)
  const sources = incomeSources(entries, month)

  const steadiness = (variability: number) =>
    t(
      variability < 0.1
        ? 'analysis.trends.steady'
        : variability < 0.35
          ? 'analysis.trends.variesLittle'
          : 'analysis.trends.variesLot',
    )

  return (
    <>
      {/* ANA-25 */}
      <SectionLabel>{t('analysis.trends.creep')}</SectionLabel>
      <Card className="flex flex-col gap-3">
        <LineChart
          label={t('analysis.trends.creepLabel')}
          lines={[
            { values: flows.points.map((point) => point.income), style: 'muted' },
            { values: flows.points.map((point) => point.spent), style: 'solid' },
          ]}
          tip={(index) => {
            const point = flows.points[index]
            if (!point) return null
            return {
              title: words.period(point.period, 'month'),
              rows: [
                {
                  key: 'spent',
                  label: t('analysis.totals.spent'),
                  value: words.text(point.spent),
                  mark: <TipMark kind="line" />,
                },
                {
                  key: 'income',
                  label: t('analysis.totals.income'),
                  value: words.text(point.income),
                  mark: <TipMark kind="dashedMuted" />,
                },
              ],
            }
          }}
        />
        <div aria-hidden className="flex gap-4 text-[0.75rem] text-text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full bg-brand" />
            {t('analysis.totals.spent')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-[1.5px] border-dashed border-text-muted" />
            {t('analysis.totals.income')}
          </span>
        </div>
        <p className="text-[0.9375rem] text-text-muted">
          {flows.spentChange === null || flows.incomeChange === null
            ? t('analysis.trends.creepLater')
            : t('analysis.trends.creepSentence', {
                spent: words.share(Math.abs(flows.spentChange)),
                spentWay: t(flows.spentChange >= 0 ? 'analysis.trends.up' : 'analysis.trends.down'),
                income: words.share(Math.abs(flows.incomeChange)),
                incomeWay: t(
                  flows.incomeChange >= 0 ? 'analysis.trends.up' : 'analysis.trends.down',
                ),
              })}
        </p>
      </Card>

      {/* ANA-15 */}
      {sources.length > 0 && (
        <>
          <SectionLabel>{t('analysis.trends.sources')}</SectionLabel>
          <ul className="overflow-hidden rounded-2xl bg-surface">
            {sources.map((source) => {
              const category =
                source.categoryId === null ? undefined : lookups.categories.get(source.categoryId)
              return (
                <FigureRow
                  key={source.categoryId ?? 'none'}
                  leading={
                    category && (
                      <CategoryTile category={category} group={lookups.groupOf(category)} />
                    )
                  }
                  title={category?.name ?? t('analysis.unknown')}
                  subtitle={steadiness(source.variability)}
                  trailing={
                    <span className="flex flex-col items-end">
                      {words.amount(source.average, 'moss')}
                      <span className="text-[0.75rem] text-text-muted">
                        {t('analysis.trends.perMonth')}
                      </span>
                    </span>
                  }
                />
              )
            })}
          </ul>
        </>
      )}
    </>
  )
}
