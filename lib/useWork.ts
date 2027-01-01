import { useState } from "react";

// For work that takes a while and may fail. `status` is "busy" on the way, "failed" if it didn't work, and
// otherwise null. `run` says whether it did.
export function useWork() {
  const [status, setStatus] = useState<"busy" | "failed" | null>(null);

  const run = async (work: () => unknown) => {
    if (status === "busy") return false;
    setStatus("busy");
    try {
      await work();
      setStatus(null);
      return true;
    } catch {
      setStatus("failed");
      return false;
    }
  };

  return [status, run] as const;
}
