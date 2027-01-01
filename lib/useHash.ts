import { useSyncExternalStore } from "react";

const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

// What the address ends with, from the # on. Null until the page runs in a browser: it is built before anyone has an
// address, and browsers never send this part to a server.
export const useHash = () =>
  useSyncExternalStore(
    subscribe,
    () => location.hash,
    () => null,
  );
