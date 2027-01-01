"use client";

import type { ComponentProps } from "react";
import type { Language } from "@/lib/languages";
import { useHash } from "@/lib/useHash";
import { useSearch } from "@/lib/useSearch";

// A link to the same page in another language. `path` is the page's address without the language, such as "/report".
// What comes after ? goes along, so the same view shows. So does what comes after #: on the page that a sticker leads
// to, it is the organization's key.
type Props = ComponentProps<"a"> & { language: Language; path: string };
export default function LanguageLink({ language, path, children, ...props }: Props) {
  const search = useSearch();
  const hash = useHash() ?? "";

  return (
    <a href={`/${language}${path}${search}${hash}`} hrefLang={language} lang={language} {...props}>
      {children}
    </a>
  );
}
