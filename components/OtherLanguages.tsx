import { useLocale } from "next-intl";
import { languages, names } from "@/lib/languages";
import LanguageLink from "./LanguageLink";

// The page in the other languages, as plain links. For the form on the sticker's page and the manager's own pages: the
// others have flags in the header.
export default function OtherLanguages({ path }: { path: string }) {
  const current = useLocale();

  return languages
    .filter((language) => language !== current)
    .map((language) => (
      <LanguageLink key={language} className="easy-tap" language={language} path={path}>
        {names[language]}
      </LanguageLink>
    ));
}
