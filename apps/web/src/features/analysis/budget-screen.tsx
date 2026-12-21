import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { AccountButton } from '../../components/shell'
import { BudgetAnalyzeView } from '../budget/analyze-view'
import { viewOf } from '../budget/month-view'
import { PlanView } from '../budget/plan-view'
import { useBudget } from '../budget/use-budget'
import { Page } from '../../components/ui/page'
import { useBack } from '../../components/shell/back'
import { ViewSwitch } from './view-switch'

export interface BudgetSearch {
  /** ANA-41: Budget › Analyze; Overview, the month's plan, when left out. */
  view?: 'analyze'
  /** BUD-57, BUD-70: the month Plan shows, by its first day; this month when left out. */
  month?: string
  /** BUD-72: that month's budget open for editing. */
  edit?: true
  /** BUD-35: Find money open on that month. */
  find?: true
}

// Epic 6 on the Budget tab, in two views (ANA-41, DL-CMP-11): Overview, a month's plan
// and its goals, and Analyze, how the months with a budget went (BUD-79). The choice
// is kept in the address so going back returns to the same view. Budget opens on
// Overview (Alejandro's call, 2026-10-20). Spending analysis moved to Transactions ›
// Analyze (his call, 2026-12-21).
export function BudgetScreen({ search }: { search: BudgetSearch }) {
  const view = search.view === 'analyze' ? 'analyze' : 'plan'
  const { t } = useTranslation()
  // DL-CMP-06: opened from another screen, a tab's page can pop back to it too.
  const back = useBack()
  const navigate = useNavigate()
  const budget = useBudget()
  const month = budget ? viewOf(budget, search) : null
  // BUD-72: a month with a budget, this one or one ahead, opens again with Edit, as a
  // list does in iOS; Done closes it, each amount already saved.
  const editing = view === 'plan' && month?.mode === 'edit'
  const editable = view === 'plan' && (month?.mode === 'track' || month?.mode === 'ahead')
  const setEditing = (edit: boolean) => {
    void navigate({
      to: '/budget',
      search: {
        ...(month && budget && month.start !== budget.view.period.start
          ? { month: month.start }
          : {}),
        ...(edit ? { edit: true as const } : {}),
      },
      replace: true,
    })
  }

  const actions = (
    <>
      {(editing || editable) && (
        <button
          type="button"
          onClick={() => {
            setEditing(!editing)
          }}
          className={`min-h-11 rounded-xl px-2 text-[1.0625rem] text-brand focus-visible:outline-2 focus-visible:outline-brand ${editing ? 'font-semibold' : ''}`}
        >
          {editing ? t('nav.done') : t('budget.edit')}
        </button>
      )}
      <AccountButton />
    </>
  )

  return (
    <Page title={t('nav.budget')} back={back} actions={actions}>
      <ViewSwitch
        value={view === 'plan' ? 'overview' : 'analyze'}
        onChange={(side) => {
          void navigate({
            to: '/budget',
            search: side === 'analyze' ? { view: 'analyze' } : {},
            replace: true,
          })
        }}
      />
      {budget &&
        (view === 'plan' ? (
          month && <PlanView budget={budget} view={month} find={search.find === true} />
        ) : (
          <BudgetAnalyzeView budget={budget} />
        ))}
    </Page>
  )
}
