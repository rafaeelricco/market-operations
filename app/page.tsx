/*
The server entry for the Market Operations Desk.

    searchParams
        |-- loadQuery --> viewOf --> Board for the selected scope
        +--> fail=1    --> initial alert failure setting for Desk

The board follows the selected period. The shell always receives the latest snapshots across all products.
*/

export { Home as default }

import { Board } from "@desk/board"
import { Desk } from "@desk/desk"
import { ViewProvider } from "@desk/use-view"
import { catalog } from "@server/catalog"
import { LATEST_PERIOD } from "@domain/ids"
import { snapshotsAt } from "@server/metrics"
import { loadQuery, viewOf } from "@desk/query"

async function Home({ searchParams }: PageProps<"/">) {
  const query = await searchParams
  const view = viewOf(loadQuery(query))
  const { place, period, product } = view
  return (
    <ViewProvider markets={catalog.markets}>
      <Desk catalog={catalog} snapshots={snapshotsAt(LATEST_PERIOD)} failSaves={query.fail === "1"} recordScope={view.evidence ? { place, period, product } : null}>
        <Board view={view} />
      </Desk>
    </ViewProvider>
  )
}
