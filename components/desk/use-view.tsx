/*
The Desk's shared URL selection and navigation progress.

ViewProvider applies each change once. History entries for evidence remember the original filters,
so browser Back and Forward can restore the return target without adding it to a shared link.
*/

"use client";

export { type UpdateView, ViewProvider, useView };

import { createSerializer, useQueryStates } from "nuqs";
import { createLoader } from "nuqs/server";
import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { changeView, type View } from "@domain/view";
import { isNavigation, queryOf, viewOf, viewParsers } from "@desk/query";

type UpdateView = (changes: Partial<View>) => void;
type ViewContextValue = {
  view: View;
  update: UpdateView;
  pending: boolean;
  evidenceOrigin: View | null;
};

const ViewContext = createContext<ViewContextValue | null>(null);
const serialize = createSerializer(viewParsers);
const loadView = createLoader(viewParsers);

function rememberOrigin(evidenceOrigin: View) {
  const origin = serialize(queryOf(evidenceOrigin));
  if (history.state?.evidenceOrigin !== origin) {
    history.replaceState({ ...history.state, evidenceOrigin: origin }, "");
  }
}

function saveEntry(entries: Map<string, View>, origin: View) {
  const key = window.navigation?.currentEntry?.key;
  if (!key) return;
  const live = new Set(window.navigation.entries().map((entry) => entry.key));
  for (const id of entries.keys()) {
    if (!live.has(id)) entries.delete(id);
  }
  entries.set(key, origin);
}

function ViewProvider({ children }: { children: ReactNode }) {
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useQueryStates(viewParsers, {
    shallow: false,
    startTransition,
  });
  const view = viewOf(query);
  const [evidenceOrigin, setEvidenceOrigin] = useState<View | null>(null);

  // The router may replace history.state while a month change is in flight.
  // The browser keeps the same entry key across those replacements.
  const origins = useRef(new Map<string, View>());

  useEffect(() => {
    function restoreOrigin(event: PopStateEvent) {
      const origin: unknown = event.state?.evidenceOrigin;
      const key = window.navigation?.currentEntry?.key;
      const saved = key ? origins.current.get(key) : undefined;
      setEvidenceOrigin(
        typeof origin === "string" ? viewOf(loadView(origin)) : (saved ?? null),
      );
    }
    window.addEventListener("popstate", restoreOrigin);
    return () => window.removeEventListener("popstate", restoreOrigin);
  }, []);

  useEffect(() => {
    if (pending || !query.evidence || !evidenceOrigin) return;
    if (serialize(loadView(location.search)) !== serialize(query)) return;
    rememberOrigin(evidenceOrigin);
  }, [pending, query, evidenceOrigin]);

  const update: UpdateView = (changes) => {
    const next = changeView(view, changes);
    const navigate = isNavigation(view, next);
    // A quick jump can leave the record before its pending render commits.
    if (
      navigate &&
      view.evidence &&
      evidenceOrigin &&
      loadView(location.search).evidence
    ) {
      saveEntry(origins.current, evidenceOrigin);
      rememberOrigin(evidenceOrigin);
    }
    if (next.evidence !== view.evidence) {
      setEvidenceOrigin(next.evidence ? view : null);
    }
    void setQuery(queryOf(next), {
      history: navigate ? "push" : "replace",
    });
  };

  return (
    <ViewContext value={{ view, update, pending, evidenceOrigin }}>
      {children}
    </ViewContext>
  );
}

function useView(): ViewContextValue {
  const context = use(ViewContext);
  if (!context) throw new Error("useView requires a ViewProvider");
  return context;
}
