import { useTranslations } from "next-intl";
import Input from "@/components/Input";
import { risks, type Stop, stops } from "@/lib/risks";
import type { Opened } from "./changes";
import styles from "./Controls.module.css";
import { type Filters, type Order, orders, type Tab } from "./filters";

const sendable = risks.filter((risk) => !stops.includes(risk as Stop)); // nobody can send the rest

// What decides which reports the list shows: the tabs, the filters and the order. `inTab` has the reports of each tab,
// and `places` each place in this one, with how many reports it has.
type Props = {
  inTab: Record<Tab, Opened[]>;
  tab: Tab;
  onTab: (tab: Tab) => void;
  places: [place: string, count: number][];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  order: Order;
  onOrder: (order: Order) => void;
};
export default function Controls({
  inTab,
  tab,
  onTab,
  places,
  filters,
  onFilters,
  order,
  onOrder,
}: Props) {
  const t = useTranslations("Manager");
  const nameOf = useTranslations("Risk");

  const filter = (name: keyof Filters) => ({
    value: filters[name],
    onChange: (value: string) => onFilters({ ...filters, [name]: value }),
  });

  return (
    <>
      <div className={styles.tabs}>
        {(Object.keys(inTab) as Tab[]).map((name) => (
          <button key={name} type="button" aria-pressed={name === tab} onClick={() => onTab(name)}>
            {t(`tabs.${name}`)} <span>{inTab[name].length}</span>
          </button>
        ))}
      </div>

      <div className={styles.filters}>
        <Input
          type="search"
          label={t("filters.search")}
          quiet
          placeholder={t("filters.search")}
          {...filter("query")}
        />
        <Input as="select" label={t("filters.risk")} quiet {...filter("risk")}>
          <option value="">{t("filters.allRisks")}</option>
          {sendable.map((risk) => (
            <option key={risk} value={risk}>
              {nameOf(risk)}
            </option>
          ))}
        </Input>
        <Input as="select" label={t("filters.place")} quiet {...filter("place")}>
          <option value="">{t("filters.allPlaces")}</option>
          {places.map(([place, count]) => (
            <option key={place} value={place}>
              {`${place} (${count})`}
            </option>
          ))}
        </Input>
        <Input
          as="select"
          label={t("sort.label")}
          quiet
          value={order}
          onChange={onOrder as (order: string) => void}
        >
          {(Object.keys(orders) as Order[]).map((name) => (
            <option key={name} value={name}>
              {t(`sort.${name}`)}
            </option>
          ))}
        </Input>
      </div>
    </>
  );
}
