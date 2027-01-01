import { useLocale, useTranslations } from "next-intl";
import { useMemo, useSyncExternalStore } from "react";
import {
  applyChanges,
  type Chosen,
  type Opened,
  untouched,
  type Wanted,
} from "@/manager/reports/changes";
import type { Report } from "@/manager/reports/data";
import { Demo, startWith } from "./data";

// The demo: the widget adds reports to it, and the manager's page shows them. Everything is saved in the visitor's own
// browser and never leaves it. The real reports are in reports/useReports.ts, in the same form.

const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener); // changes in other tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

// Only null means a new demo. A failed read must never let a write replace existing data.
const load = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined;
  }
};

type Saved = Demo & { damaged?: boolean };
type Texts = (name: string) => string;
function parse(text: string | null | undefined, t: Texts): Saved {
  if (text === null) return startWith(t);
  try {
    return Demo.parse(JSON.parse(text!));
  } catch {
    return { ...startWith(t), damaged: true };
  }
}

const save = (key: string, data: Demo | null) => {
  // Propagate write failures so neither screen claims the change was saved.
  if (data) localStorage.setItem(key, JSON.stringify(data));
  else localStorage.removeItem(key);
  listeners.forEach((listener) => listener());
};

// What data.ts has, and what can be done with it. `latest` gives what is saved right now, also by another tab.
export function useDemo() {
  const t = useTranslations("Examples") as Texts;
  const key = `uhoh-demo-10-${useLocale()}`; // a new number forgets what was saved in an older form
  const saved = useSyncExternalStore(
    subscribe,
    () => load(key),
    () => null,
  );

  const demo = useMemo(() => parse(saved, t), [saved, t]);
  const latest = () => {
    const text = load(key);
    return text === saved ? demo : parse(text, t);
  };
  const update = (changesTo: (data: Demo) => Partial<Demo> | undefined) => {
    const data = latest();
    if (data.damaged) throw new Error("Reset the demo first");
    save(key, { ...data, ...changesTo(data) });
  };

  return {
    ...demo,
    latest,
    update,

    // Keep the widget's ID so a confirmation from before a reset can't affect a new report.
    add: (id: string, report: Report) =>
      update(({ reports }) => {
        if (reports.some((one) => one.id === id)) return; // same submission retried
        return { reports: [...reports, { id, ...untouched, ...report }] };
      }),

    change: (id: Opened["id"], changes: Wanted) =>
      update(({ reports }) => ({
        reports: reports.map((report) =>
          report.id === id ? { ...report, ...applyChanges(report, changes) } : report,
        ),
      })),

    // For good. Needed when someone has written a name, for example. Only counted: nothing about the report is kept.
    remove: (chosen: Chosen[]) =>
      update(({ reports, deleted }) => {
        const remaining = reports.filter((report) => !chosen.some(({ id }) => id === report.id));
        // A second tab may have already deleted it.
        return { reports: remaining, deleted: deleted + (reports.length - remaining.length) };
      }),

    // Back to the examples.
    restart: () => save(key, null),
  };
}
