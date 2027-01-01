import { useLocale, useTranslations } from "next-intl";
import { type ComponentProps, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Button from "@/components/Button";
import DeletedCount from "@/components/DeletedCount";
import { ArrowLeft } from "@/components/Icons";
import { moveTo, useSearch } from "@/lib/useSearch";
import Page from "@/manager/shared/Page";
import layout from "@/manager/shared/Page.module.css";
import type { Chosen, Opened, Wanted } from "./changes";
import Choose from "./Choose";
import Controls from "./Controls";
import { filterReports, type Filters, groupReports, type Order, type Tab } from "./filters";
import styles from "./Manager.module.css";
import ReportDetails from "./ReportDetails";
import ReportList from "./ReportList";

const noFilters: Filters = { query: "", risk: "", place: "" };

// Where the manager works: the list of reports, and the chosen one beside it. On small screens there is
// room for one of them at a time.
//
// It gets all `reports`, and the `deleted` ones as a count. Changes and deletions carry the version that the manager
// saw. Everything else goes to Page.tsx.
//
// The tab and the chosen report are in the address, so they are still there when the page loads again. The filters are
// not: a place and a search can say what a report is about.
type Props = Omit<ComponentProps<typeof Page>, "children"> & {
  reports: Opened[];
  deleted: number;
  onChange: (id: Opened["id"], changes: Wanted, version: Opened["version"]) => unknown;
  onDelete: (chosen: Chosen[]) => unknown;
  takesFocus: boolean;
};
export default function Manager({
  reports: all,
  deleted,
  onChange,
  onDelete,
  takesFocus,
  ...page
}: Props) {
  const t = useTranslations("Manager");
  const locale = useLocale();
  const address = new URLSearchParams(useSearch());
  const tab = address.get("tab") === "fixed" ? "fixed" : "open";
  const chosen = address.get("report"); // id of the report that was picked
  const [filters, setFilters] = useState(noFilters);
  const [order, setOrder] = useState<Order>("risk");
  const [message, setMessage] = useState(""); // what just happened
  // While they choose many: the version of each chosen one, by its id.
  const [marks, setMarks] = useState<Map<Opened["id"], Opened["version"]> | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const detailsHeading = useRef<HTMLHeadingElement>(null);

  const { inTab, places } = useMemo(() => groupReports(all, tab, locale), [all, tab, locale]);
  const { active, reports } = useMemo(() => {
    // A refresh or a trip back in history can remove the selected place from this tab.
    const active =
      filters.place && !places.some(([place]) => place === filters.place)
        ? { ...filters, place: "" }
        : filters;
    return { active, reports: filterReports(inTab[tab], active, order) };
  }, [inTab, tab, places, filters, order]);

  // Beside the list there is always a report. On small screens it only shows when it was picked. One that was picked
  // stays when the list no longer has it, as the manager may be writing about it: another manager can have fixed it, or
  // a search left it out.
  const picked = all.find(({ id }) => String(id) === chosen);
  const current = picked ?? reports[0];

  // One that somebody has changed or deleted meanwhile isn't chosen any more.
  const marked =
    marks && inTab[tab].filter(({ id, version }) => marks.has(id) && marks.get(id) === version);
  const markedIds = marked && new Set(marked.map(({ id }) => id));
  const hidden = marked ? marked.length - reports.filter(({ id }) => markedIds!.has(id)).length : 0;

  const isFiltered = Object.values(active).some(Boolean);

  // On small screens the report takes the place of the list, so the focus follows along.
  useEffect(() => {
    if (chosen === null || list.current!.offsetParent) return;
    detailsHeading.current?.focus();
    window.scrollTo(0, 0);
  }, [chosen]);

  // The button that they came back with from the settings is gone.
  useEffect(() => {
    if (takesFocus) title.current!.focus();
  }, [takesFocus]);

  const show = (name: Tab, report?: Opened["id"]) =>
    moveTo({ tab: name === "open" ? undefined : name, report });

  const choose = ({ id, version }: Opened) => {
    if (marks) {
      const next = new Map(marks);
      if (markedIds!.has(id)) next.delete(id);
      else next.set(id, version);
      setMarks(next);
      return;
    }
    show(tab, id);
    setMessage("");
  };

  // The list may have been hidden, so it has to be back before its heading can take the focus.
  const showList = (news = "") => {
    flushSync(() => {
      show(tab);
      setMessage(news);
    });
    title.current?.focus();
  };

  const showTab = (name: Tab) => {
    show(name);
    setFilters(noFilters);
    setMarks(null);
    setMessage("");
  };

  // A report that is fixed or reopened goes to the other tab, and the next one takes its place.
  const change = async (changes: Wanted, version = current.version) => {
    await onChange(current.id, changes, version);
    if (changes.fixed === undefined) return;
    showList(t(changes.fixed ? "fix.done" : "reopen.done"));
  };

  const remove = async (version: Opened["version"]) => {
    await onDelete([{ id: current.id, version }]);
    showList(t("remove.done"));
  };

  const markAll = () =>
    setMarks(new Map([...marked!, ...reports].map(({ id, version }) => [id, version])));

  const removeMarked = async () => {
    await onDelete(marked!.map(({ id, version }) => ({ id, version })));
    setMarks(null);
    showList(t("choose.done", { count: marked!.length }));
  };

  return (
    <Page {...page}>
      <main className={`wrap ${styles.main}`} data-picked={Boolean(picked)}>
        <div
          ref={list}
          className={`${layout.panel} ${styles.list}`}
          data-empty={!inTab[tab].length}
        >
          <div className={styles.heading}>
            <h1 ref={title} tabIndex={-1}>
              {t("name")}
            </h1>
            <p role="status">{message}</p>
          </div>

          <Controls
            inTab={inTab}
            tab={tab}
            onTab={showTab}
            places={places}
            filters={active}
            onFilters={setFilters}
            order={order}
            onOrder={setOrder}
          />

          {(marks || inTab[tab].length > 1) && (
            <Choose
              key={tab}
              marked={marked}
              hidden={hidden}
              onStart={() => {
                setMarks(new Map());
                setMessage("");
              }}
              onAll={markAll}
              onStop={() => setMarks(null)}
              onDelete={removeMarked}
            />
          )}

          {reports.length > 0 && (
            <ReportList reports={reports} current={current} marked={markedIds} onChoose={choose} />
          )}
          {/* Always there, or screen readers wouldn't notice when it gets some words. */}
          <p className={styles.empty} aria-live="polite">
            {!reports.length && t(`empty.${isFiltered ? "filtered" : tab}`)}
          </p>

          <div className={styles.end}>
            <p>{t(`below.${tab}`)}</p>
            <DeletedCount deleted={deleted} />
          </div>
        </div>

        {current && (
          // Whoever does something with a report has picked it. Otherwise a new one could take its place as they write.
          <div className={`${layout.panel} ${styles.detail}`} onFocus={() => show(tab, current.id)}>
            <div className={styles.back}>
              <Button
                label={t("back")}
                icon={<ArrowLeft />}
                variant="line"
                onClick={() => showList()}
              />
            </div>
            <ReportDetails
              key={current.id}
              report={current}
              headingRef={detailsHeading}
              onChange={change}
              onDelete={remove}
            />
          </div>
        )}
      </main>
    </Page>
  );
}
