import { useLocale } from "next-intl";
import type { ReactNode } from "react";
import DocumentLinks from "@/components/DocumentLinks";
import Footer from "@/components/Footer";
import NavLinks from "@/components/NavLinks";
import Header from "./Header";

// What the pages of the site have in common: the bar at the top and the one at the bottom. `path` is the page's address
// without the language, and nothing for the start page.
export default function Frame({ path = "", children }: { path?: string; children: ReactNode }) {
  const locale = useLocale();
  const home = path && `/${locale}`; // the start page, for links from other pages to its sections

  return (
    <>
      <Header path={path} home={home} />
      <main id="main">{children}</main>
      <Footer home={`${home}#top`}>
        <NavLinks home={home} />
        <DocumentLinks />
      </Footer>
    </>
  );
}
