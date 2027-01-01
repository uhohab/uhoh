import { useLocale, useTranslations } from "next-intl";

const sections = ["steps", "safe", "questions"] as const; // their ids on the start page

// The menu links as list items, shared by the header and the footer. Put them in a <ul>. `home` goes before the links
// to sections, on pages other than the start page.
export default function NavLinks({ home }: { home: string }) {
  const t = useTranslations("Nav");
  const locale = useLocale();

  return (
    <>
      {sections.map((id) => (
        <li key={id}>
          <a href={`${home}#${id}`}>{t(id)}</a>
        </li>
      ))}
      <li>
        <a href={`/${locale}/manager`}>{t("login")}</a>
      </li>
    </>
  );
}
