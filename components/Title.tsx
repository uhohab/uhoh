import { useTranslations } from "next-intl";
import type { Part } from "@/i18n/request";

// A heading. `of` is the part of the language files that has it as its `title`, such as "Try" or "Why.uhoh". The words
// between <em> and </em> there get the italic font. `as` changes the level.
export type Heading = "h1" | "h2" | "h3";
export default function Title({ as: Heading = "h2", of }: { as?: Heading; of: Part<"title"> }) {
  const t = useTranslations(of as "Try");
  return <Heading>{t.rich("title", { em: (words) => <em>{words}</em> })}</Heading>;
}
