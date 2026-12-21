import { useTranslation } from 'react-i18next'
import { SegmentedControl } from '../../components/ui/segmented-control'

/** ANA-41: the two views of Transactions, Budget and Wallets. */
export type PageView = 'overview' | 'analyze'

/**
 * ANA-41, DL-CMP-11: Overview is the tab as it is today; Analyze shows its trends.
 * Each tab keeps the choice in its address, so going back returns to the same view.
 */
export function ViewSwitch({
  value,
  onChange,
}: {
  value: PageView
  onChange: (view: PageView) => void
}) {
  const { t } = useTranslation()
  return (
    <SegmentedControl
      label={t('analysis.views.label')}
      options={[
        { value: 'overview', label: t('analysis.views.overview') },
        { value: 'analyze', label: t('analysis.views.analyze') },
      ]}
      value={value}
      onChange={onChange}
    />
  )
}
