/*
The server entry for the Market Operations Desk.

    searchParams
        |-- loadView  --> viewOf --> Board for the selected scope
        +--> fail=1    --> initial alert failure setting for Desk

The board follows the selected period. The shell always receives the latest snapshots across all products.
*/

export { Home as default };

import { createLoader } from "nuqs/server";
import { Board } from "@desk/board";
import { Desk } from "@desk/desk";
import { ViewProvider } from "@desk/use-view";
import { catalog } from "@server/catalog";
import { LATEST_PERIOD } from "@domain/ids";
import { snapshotsAt } from "@server/metrics";
import { viewOf, viewParsers } from "@desk/query";

const loadView = createLoader(viewParsers);

async function Home({ searchParams }: PageProps<"/">) {
  const query = await searchParams;
  const view = viewOf(loadView(query));
  const { place, period, product } = view;
  return (
    <ViewProvider>
      <Desk
        catalog={catalog}
        snapshots={snapshotsAt(LATEST_PERIOD)}
        failSaves={query.fail === "1"}
        recordScope={view.evidence ? { place, period, product } : null}
      >
        <Board view={view} />
      </Desk>
    </ViewProvider>
  );
}
