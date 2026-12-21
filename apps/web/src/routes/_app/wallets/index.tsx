import { createFileRoute } from '@tanstack/react-router'
import { WalletsScreen, type WalletsSearch } from '../../../features/wallets'

export const Route = createFileRoute('/_app/wallets/')({
  // ANA-41: the Overview | Analyze switch, kept in the address so back returns to it.
  validateSearch: (search: Record<string, unknown>): WalletsSearch =>
    search.view === 'analyze' ? { view: 'analyze' } : {},
  component: Wallets,
})

function Wallets() {
  const search = Route.useSearch()
  return <WalletsScreen search={search} />
}
