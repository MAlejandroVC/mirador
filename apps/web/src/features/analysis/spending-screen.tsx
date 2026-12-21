import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AccountButton } from '../../components/shell'
import { useBack } from '../../components/shell/back'
import { Button } from '../../components/ui/button'
import { EmptyState } from '../../components/ui/empty-state'
import { ChartPieSliceIcon, FunnelIcon } from '../../components/ui/icons'
import { Page } from '../../components/ui/page'
import { ToolbarButton } from '../../components/ui/toolbar-button'
import { useQuickAdd } from '../quick-add'
import { FilterSheet } from '../transactions/filter-sheet'
import { analysisFilters, setAnalysisState } from './analysis-state'
import { PeriodHeader } from './period-header'
import { SpendingView } from './spending-view'
import { useAnalysis } from './use-analysis'
import { useWords } from './use-words'
import { ViewSwitch } from './view-switch'

// ANA-41: Transactions › Analyze, the trends behind what was spent (Epic 5). It was
// Budget's Spending side until Alejandro moved it here (2026-12-21), so Budget's own
// Analyze can show how the budgets went. The period and the filters are the analysis
// ones (ANA-02, ANA-03), shared with every question it opens.
export function SpendingScreen() {
  const { t } = useTranslation()
  const back = useBack()
  const navigate = useNavigate()
  const quickAdd = useQuickAdd()
  const analysis = useAnalysis()
  const [filtering, setFiltering] = useState(false)
  const filters = analysis ? analysisFilters(analysis.state.filter) : 0
  const words = useWords(analysis?.context.currency ?? 'USD', analysis?.today ?? '')

  const actions = (
    <>
      {analysis && analysis.all.length > 0 && (
        <ToolbarButton
          icon={FunnelIcon}
          label={filters > 0 ? t('filters.titleCount', { count: filters }) : t('filters.title')}
          active={filters > 0}
          onClick={() => {
            setFiltering(true)
          }}
        />
      )}
      <AccountButton />
    </>
  )

  return (
    <Page title={t('nav.transactions')} back={back} actions={actions}>
      <ViewSwitch
        value="analyze"
        onChange={(view) => {
          if (view === 'overview') void navigate({ to: '/transactions', replace: true })
        }}
      />
      {analysis &&
        (analysis.all.length === 0 ? (
          // DL-CMP-14: what will appear here, and the button that starts it.
          <EmptyState
            icon={ChartPieSliceIcon}
            title={t('analysis.empty.title')}
            action={
              <Button className="mt-1 px-6" onClick={quickAdd.open}>
                {t('transactions.empty.action')}
              </Button>
            }
          >
            {t('analysis.empty.body')}
          </EmptyState>
        ) : (
          <>
            <PeriodHeader analysis={analysis} />
            <SpendingView analysis={analysis} words={words} />
          </>
        ))}
      {analysis && (
        <FilterSheet
          analysis
          open={filtering}
          ledger={analysis.ledger}
          value={analysis.state.filter}
          onChange={(filter) => {
            setAnalysisState({ filter })
          }}
          onClose={() => {
            setFiltering(false)
          }}
        />
      )}
    </Page>
  )
}
