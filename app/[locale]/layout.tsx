import { getLocale, getTranslations } from "next-intl/server";
import { Figtree, Gabarito, Source_Serif_4 } from "next/font/google";
import BrowserText from "@/components/BrowserText";
import { brand, site, slogan } from "@/lib/company";
import { languages } from "@/lib/languages";
import "../globals.css";

// next/font hosts these on our own domain. The styles use them through the CSS variables, which also
// hold the backup fonts. Next.js reads the settings without running the code, so each font has to
// spell out its own.
//
// "optional" keeps the text still: a font that isn't there when the page shows waits for the next page, instead of
// changing the words while someone reads them.
const display = Gabarito({
  subsets: ["latin"],
  display: "optional",
  fallback: ["system-ui", "sans-serif"],
  variable: "--font-display",
});
const body = Figtree({
  subsets: ["latin"],
  display: "optional",
  fallback: ["system-ui", "sans-serif"],
  variable: "--font-body",
});
const serif = Source_Serif_4({
  subsets: ["latin"],
  display: "optional",
  style: "italic",
  axes: ["opsz"],
  fallback: ["Georgia", "serif"],
  variable: "--font-serif",
});

// Every page is built once in each language.
export const generateStaticParams = () => languages.map((locale) => ({ locale }));

// Shown in the browser tab, in search results and when someone shares the link, together with public/share.png.
// Pages other than the start page give a title of their own, which comes after the name.
export async function generateMetadata() {
  const t = await getTranslations("Hero");

  return {
    metadataBase: new URL(site),
    title: { default: `${brand}: ${slogan.join(" ")}`, template: `${brand}: %s` },
    description: t("description"),
    openGraph: { images: { url: "/share.png", width: 1200, height: 630 } },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();

  return (
    // data-scroll-behavior tells Next.js that globals.css turns on smooth scrolling.
    <html
      lang={locale}
      className={`${display.variable} ${body.variable} ${serif.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>
        <BrowserText parts={["Crash"]}>{children}</BrowserText>
      </body>
    </html>
  );
}
