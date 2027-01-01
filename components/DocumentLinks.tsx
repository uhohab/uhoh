import { useLocale, useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { source } from "@/lib/company";
import { documents } from "@/lib/documents";

// Links to the pages with nothing but text, and to the code, as list items. Put them in a <ul>. `props` go to the
// links.
export default function DocumentLinks(props: ComponentProps<"a">) {
  const t = useTranslations("Footer");
  const locale = useLocale();

  const links = Object.keys(documents).map((path) => [path.slice(1), `/${locale}${path}`]);

  return [...links, ["source", source]].map(([name, address]) => (
    <li key={name}>
      <a href={address} {...props}>
        {t(name as "source")}
      </a>
    </li>
  ));
}
