/*
The server entry for the Market Operations Desk.

*/

export { Home as default };

import { createLoader } from "nuqs/server";
import { Board } from "@desk/board";
import { Desk } from "@desk/desk";
import { ViewProvider } from "@desk/use-view";
import { catalog } from "@server/catalog";


import { viewOf, viewParsers } from "@desk/query";

const loadView = createLoader(viewParsers);

async function Home({ searchParams }: PageProps<"/">) {
  const query = await searchParams;
  const view = viewOf(loadView(query));
  return (
    <ViewProvider>
      <Desk
        catalog={catalog}
      >
        <Board view={view} />
      </Desk>
    </ViewProvider>
  );
}
