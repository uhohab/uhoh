import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { copyright, registration } from "@/lib/company";
import { version } from "@/lib/version";
import styles from "./Footer.module.css";
import Logo from "./Logo";

// The dark bar at the bottom of the page: the logo, links and the small print. `home` is where the logo leads, if
// anywhere. `children` are the links, as list items. The site and the manager's page have some of their own.
export default function Footer({ home, children }: { home?: string; children: ReactNode }) {
  const t = useTranslations("Footer");

  return (
    <footer className={styles.footer}>
      <div className={`wrap ${styles.row}`}>
        <Logo href={home} />
        {children && (
          <nav aria-label={t("nav")}>
            <ul>{children}</ul>
          </nav>
        )}
        <p className={styles.company}>
          {copyright} <span>{`(${registration.number})`}</span>
          <br />
          {version}
        </p>
      </div>
    </footer>
  );
}
