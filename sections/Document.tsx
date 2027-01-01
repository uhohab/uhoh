import { useLocale, useMessages, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { b, linkTo, useDocumentLinks } from "@/components/tags";
import Title from "@/components/Title";
import { accessibilityDate, company, contact, email, registration, termsDate } from "@/lib/company";
import { documents } from "@/lib/documents";
import { translationsOf } from "@/lib/languages";
import styles from "./Document.module.css";
import Frame from "./Frame";

// For generateMetadata in the pages that show a Document. `path` is the page's address without the language.
type Path = keyof typeof documents;
export async function metadataOf(path: Path) {
  const t = await getTranslations("Footer"); // it is called the same as the link to it
  return {
    title: t(path.slice(1) as "privacy"),
    alternates: translationsOf(path, await getLocale()),
  };
}

// A page with nothing but text, such as the terms. The language files decide what is on it. Each group of texts there
// is a section: its title, and then one paragraph for each of the others, in the same order. The name of the group is
// its id, so that a link can lead to it. With `numbered`, the sections get numbers to refer to.
type Texts = { title: string } & Record<string, string>;
type Props = { path: Path; numbered?: boolean };
export default function Document({ path, numbered = false }: Props) {
  const of = documents[path];
  const t = useTranslations(of);
  const locale = useLocale();
  const values = {
    company,
    contact,
    email,
    us: useCompany(),
    version: new Date(termsDate),
    checked: new Date(accessibilityDate),
    b,
    write: linkTo(`mailto:${email}`),
    clauses: linkTo(
      `https://eur-lex.europa.eu/legal-content/${locale.toUpperCase()}/TXT/?uri=CELEX:32021D0915`,
    ),
    bunny: linkTo("https://bunny.net/gdpr/sub-processors/"),
    cloudflare: linkTo("https://www.cloudflare.com/gdpr/subprocessors/"),
    transfers: linkTo("https://www.cloudflare.com/cloudflare-customer-dpa/"),
    ...useDocumentLinks(),
  };
  const sections = Object.entries<unknown>(useMessages()[of]).filter(
    ([, part]) => typeof part === "object",
  ) as [string, Texts][];

  return (
    <Frame path={path}>
      <article className={`wrap ${styles.text}`} id="top">
        <Title as="h1" of={of} />
        {t.has("intro") && <p>{t.rich("intro", values)}</p>}
        {sections.map(([section, { title, ...texts }], index) => (
          <section key={section} id={section}>
            <h2>{numbered ? `${index + 1}. ${title}` : title}</h2>
            {Object.keys(texts).map((text) => (
              <p key={text}>{t.rich(`${section}.${text}` as "intro", values)}</p>
            ))}
          </section>
        ))}
      </article>
    </Frame>
  );
}

// The company with everything that the law wants to know about it, as far as it is there yet.
function useCompany() {
  const t = useTranslations("Document");
  const { number, address, seat, vat } = registration;
  return [
    company,
    number && t("number", { number }),
    address,
    seat && t("seat", { seat }),
    vat && t("vat", { vat }),
  ]
    .filter(Boolean)
    .join(", ");
}
