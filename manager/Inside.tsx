import { useLocale, useTranslations } from "next-intl";
import { type ComponentProps, useEffect, useState } from "react";
import { brand } from "@/lib/company";
import { moveTo, useSearch } from "@/lib/useSearch";
import Manager from "@/manager/reports/Manager";
import Settings, { type ForSettings } from "@/manager/settings/Settings";
import NewTerms from "./NewTerms";

export const showSettings = () => moveTo({ view: "settings" });
export const useIsInSettings = () => new URLSearchParams(useSearch()).get("view") === "settings";

// What a manager sees once they are in: the reports or the settings, with the same menu. The real page and the demo are
// both this, and only give it different things. Nothing here says which one it is, so they can't look different:
// demo.test.ts sees to that.
//
// `path` is the address of the page without the language, and `account` is who is in: see useAccount.ts. Manager.tsx and
// Settings.tsx say what the rest is.
type List = ComponentProps<typeof Manager>;
type Props<Kept> = ForSettings<Kept> &
  Pick<List, "onChange" | "onDelete"> &
  Partial<Pick<List, "reports" | "deleted">> & {
    path: string;
    onAcceptTerms: () => unknown;
    onLogOut: () => unknown;
  };
export default function Inside<Kept>({
  path,
  account,
  reports,
  deleted,
  onChange,
  onDelete,
  onAcceptTerms,
  onLogOut,
  ...settings
}: Props<Kept>) {
  const t = useTranslations("Account");
  const locale = useLocale();
  const isInSettings = useIsInSettings();
  const list = useTranslations("Manager");
  const [hasBeenInSettings, setHasBeenInSettings] = useState(isInSettings);
  if (isInSettings && !hasBeenInSettings) setHasBeenInSettings(true);

  // Both are at the same address, but the title of the window tells them apart.
  const title = isInSettings ? t("settings") : list("name");
  useEffect(() => {
    document.title = `${brand}: ${title}`;
  }, [title]);

  const page = {
    organization: account.organization,
    home: `/${locale}${path}`, // the list of reports, also from the settings
    path,
    menu: (
      <>
        <MenuItem label={t("settings")} isCurrent={isInSettings} onClick={showSettings} />
        <MenuItem label={t("logOut")} onClick={onLogOut} />
      </>
    ),
    notice: <NewTerms accepted={account.terms} onAccept={onAcceptTerms} />,
  };

  if (isInSettings)
    return <Settings {...page} {...settings} account={account} onClose={() => moveTo({})} />;
  return (
    <Manager
      {...page}
      reports={reports!}
      deleted={deleted!}
      onChange={onChange}
      onDelete={onDelete}
      takesFocus={hasBeenInSettings}
    />
  );
}

// `isCurrent` is for the one that shows now.
type Item = { label: string; isCurrent?: boolean; onClick: () => unknown };
function MenuItem({ label, isCurrent = false, onClick }: Item) {
  return (
    <li>
      <button type="button" aria-current={isCurrent ? "page" : undefined} onClick={onClick}>
        {label}
      </button>
    </li>
  );
}
