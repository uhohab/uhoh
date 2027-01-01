import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Button from "@/components/Button";
import LanguageLink from "@/components/LanguageLink";
import Logo from "@/components/Logo";
import Menu from "@/components/Menu";
import NavLinks from "@/components/NavLinks";
import SignUpButton from "@/components/SignUpButton";
import { languages, names } from "@/lib/languages";
import swedish from "@/public/flag-se.svg";
import american from "@/public/flag-us.svg";
import styles from "./Header.module.css";

const flags = { sv: swedish, en: american };

// The bar at the top, which stays in view while scrolling. Only the menu and the links behind the flags run in the
// browser. `path` and `home` come from Frame.tsx.
export default function Header({ path, home }: { path: string; home: string }) {
  const t = useTranslations("Header");
  const current = useLocale();

  return (
    <>
      {/* For keyboards and screen readers: the first thing Tab reaches, and hidden until then. */}
      <div className={styles.skip}>
        <Button label={t("skip")} href="#main" />
      </div>
      <header className={styles.header}>
        <div className={`wrap ${styles.row}`}>
          <Logo href={`${home}#top`} />
          <Menu label={t("nav")} button={t("menu")}>
            <NavLinks home={home} />
          </Menu>
          <SignUpButton size="small" />
          <div className={styles.flags}>
            {languages.map((language) => (
              <LanguageLink
                key={language}
                language={language}
                path={path}
                aria-current={language === current ? "true" : undefined}
              >
                <Image src={flags[language]} alt={names[language]} loading="eager" />
              </LanguageLink>
            ))}
          </div>
        </div>
      </header>
    </>
  );
}
