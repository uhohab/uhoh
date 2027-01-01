import { useLocale } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { documents } from "@/lib/documents";

// What the tags in the language files turn into. t.rich("text", { b, write: linkTo("mailto:…") }) makes the words between
// <b> and </b> bold, and a link of those between <write> and </write>.
export const b = (words: ReactNode) => <strong>{words}</strong>;

// `props` go to the link.
export const linkTo = (href: string, props?: ComponentProps<"a">) =>
  function Link(words: ReactNode) {
    return (
      <a href={href} {...props}>
        {words}
      </a>
    );
  };

// For texts with <privacy>, <terms> or <gdpr> in them.
export function useDocumentLinks(props?: ComponentProps<"a">) {
  const locale = useLocale();
  return Object.fromEntries(
    Object.keys(documents).map((path) => [path.slice(1), linkTo(`/${locale}${path}`, props)]),
  );
}
