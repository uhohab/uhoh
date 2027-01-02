import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import DocumentLinks from "@/components/DocumentLinks";
import Footer from "@/components/Footer";
import Logo from "@/components/Logo";
import Menu from "@/components/Menu";
import Organization from "@/components/Organization";
import OtherLanguages from "@/components/OtherLanguages";
import styles from "./Page.module.css";

// What the manager's own pages have in common: the footer, and for those who are in, a bar at the top with the ID of
// their `organization` and a `menu`, as list items. `home` is where the logo leads, if anywhere, and `notice` stands above
// the rest.
//
// `path` is the page's address without the language, for the links in the footer. It is left out where someone makes a
// key. Then nothing leads away from the page: whoever came back would get other words than the ones they printed.
type Props = {
  organization?: string;
  menu?: ReactNode;
  home?: string;
  path?: string;
  notice?: ReactNode;
  children: ReactNode;
};
export default function Page({ organization, menu, home, path, notice, children }: Props) {
  return (
    <div className={`${styles.page} ${styles.tool}`}>
      {organization && <Top organization={organization} menu={menu} home={home} />}
      {notice}
      {children}
      <Footer home={home}>
        {path && (
          <>
            {/* In a tab of their own, so what someone is writing here stays. */}
            <DocumentLinks target="_blank" />
            <li>
              <OtherLanguages path={path} />
            </li>
          </>
        )}
      </Footer>
    </div>
  );
}

type Bar = { organization: string } & Pick<Props, "menu" | "home">;
function Top({ organization, menu, home }: Bar) {
  const t = useTranslations("Header");

  return (
    <header className={styles.top}>
      <div className={`wrap ${styles.row}`}>
        <Logo href={home} />
        <Menu label={t("nav")} button={t("menu")}>
          {menu}
        </Menu>
        <Organization id={organization} />
      </div>
    </header>
  );
}
