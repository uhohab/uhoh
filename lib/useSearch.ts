import { useSyncExternalStore } from "react";

const MOVED = "uhoh:moved"; // browsers say when someone goes back or forward, but not when the page itself moves

const subscribe = (listener: () => void) => {
  const events = ["popstate", MOVED];
  events.forEach((event) => window.addEventListener(event, listener));
  return () => events.forEach((event) => window.removeEventListener(event, listener));
};

// Shows another view of the same page, and gives it an address of its own. `values` replaces everything after the ?,
// and what is undefined is left out. They may end up in a log, so nothing that is locked elsewhere may be in them.
export function moveTo(values: Record<string, string | number | undefined>) {
  const search = new URLSearchParams(
    Object.entries(values).filter(([, value]) => value) as [string, string][],
  ).toString();
  const address = location.pathname + (search && `?${search}`);
  if (address === location.pathname + location.search) return;
  history.pushState(null, "", address);
  window.dispatchEvent(new Event(MOVED));
}

// What the address has after the ?, as text. Empty until the page runs in a browser. Next.js has useSearchParams, but
// then the page couldn't be built with anything in it.
export const useSearch = () =>
  useSyncExternalStore(
    subscribe,
    () => location.search,
    () => "",
  );
