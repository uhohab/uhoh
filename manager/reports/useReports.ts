import { useTranslations } from "next-intl";
import useSWR from "swr";
import { api, type ApiError } from "@/lib/api";
import { contextOf, keysFrom, seal, toBytes } from "@/lib/seal";
import type { ManagerKeys } from "@/manager/key/keys";
import { applyChanges, type Chosen, type Opened, type Wanted } from "./changes";
import { openReport, type Saved } from "./openReport";
import { type Page, readReports } from "./pages";

const AT_A_TIME = 100; // to delete: the server takes no more

// Shared by the live list and the on-demand CSV. Only a fresh, complete read can become a download.
type MaybeKeys = ManagerKeys | null | undefined;
export function useReadReports(organization: string, keys: MaybeKeys) {
  const t = useTranslations("Manager.unreadable");
  const unreadable = { danger: t("danger"), place: t("place") };
  return (options?: { exporting?: boolean }) =>
    readReports(
      { organization, publicKey: keys!.publicKey },
      api<Page<Saved>>,
      (one) => openReport({ organization, keys: keys!, unreadable }, one),
      options,
    );
}

export function useReports(organization: string, keys: MaybeKeys) {
  const read = useReadReports(organization, keys);
  const { data, error, mutate } = useSWR(
    keys && ["manager/reports", organization, keys.publicKey],
    () => read(),
  );

  // Both edits and deletions refer to the revision the manager confirmed. On a conflict show
  // what changed, keeping the draft in the form.
  const send = (path: string, method: string, data: object) =>
    api(path, { method, organization, data: { publicKey: keys!.publicKey, ...data } });

  const save = (id: Opened["id"], version: Opened["version"], changes: object) =>
    send(`manager/reports/${id}`, "PUT", { version, ...changes }).finally(() => mutate());

  // If some have changed, the rest still goes, and then it throws.
  const remove = async (chosen: Chosen[]) => {
    let conflict: unknown;
    try {
      for (let i = 0; i < chosen.length; i += AT_A_TIME)
        await send("manager/reports", "DELETE", { reports: chosen.slice(i, i + AT_A_TIME) }).catch(
          (error: ApiError) => {
            if (error.status !== 409) throw error;
            conflict = error;
          },
        );
    } finally {
      await mutate();
    }
    if (conflict) throw conflict;
  };

  const change = async (id: Opened["id"], changes: Wanted, version: Opened["version"]) => {
    const report = data!.reports.find((one) => one.id === id);
    if (!report || report.version !== version) throw new Error("The report changed");
    const changed = applyChanges(report, changes);
    const { fixed, shared } = changed;
    // Only a published fix needs a second copy for everyone with the sticker.
    let note: string | null = null;
    if (fixed && shared) {
      const readers = await keysFrom(toBytes(keys!.noteSecret));
      note = await seal(readers.publicKey, shared, contextOf.note(organization));
    }
    await save(id, version, {
      state: await seal(keys!.publicKey, changed, contextOf.state(organization, id as string)),
      note,
      fixed,
    });
  };

  return { ...data, error, retry: mutate, change, remove };
}
