import type { Messages, NestedKeyOf } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import * as address from "next/root-params";
import type { Language } from "@/lib/languages";
import type en from "@/messages/en.json";

// From here TypeScript knows the languages and the names of the texts, so it finds one that is misspelled.
declare module "next-intl" {
  interface AppConfig {
    Locale: Language;
    Messages: typeof en;
  }
}

// The parts that have all of these texts. With "title" it is "Try", "Why.uhoh" and many more.
type Name = NestedKeyOf<Messages>;
export type Part<Texts extends string> = {
  [Each in Name]: `${Each}.${Texts}` extends Name ? Each : never;
}[Name];

// Tells next-intl which language a page is in, and where its text is. The language is the first part of the address:
// the folder app/[locale].
export default getRequestConfig(async () => {
  const locale = (await address.locale()) as Language;
  const { default: messages } = await import(`../messages/${locale}.json`);
  return {
    locale,
    messages,
    timeZone: "UTC", // our dates have no time: see lib/day.ts
    // A missing text stops the build. The parts that run in the browser show its name instead.
    onError(error) {
      throw error;
    },
  };
});
