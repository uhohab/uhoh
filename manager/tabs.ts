// Only send a signal. Each tab has its own private cache but shares the login cookie.
function connect() {
  if (typeof window === "undefined" || !window.BroadcastChannel) return null;
  try {
    return new BroadcastChannel("uhoh-session");
  } catch {
    return null; // Some browsers block cross-tab messaging along with storage.
  }
}

export type News = "lock" | "changed" | "used";
type Tabs = Omit<BroadcastChannel, "postMessage"> & { postMessage: (news: News) => void };
export const tabs: Tabs | null = connect();
export const sessionChanged = () => tabs?.postMessage("changed");
