// The languages, each called what those who speak it call it. The site, the server and the emails all go by this list.
// docs/development.md says what else a new one needs.
export const names = { sv: "Svenska", en: "English" };
export type Language = keyof typeof names;
export const languages = Object.keys(names) as Language[];
export const fallback = "en"; // for visitors who read none of them

// Tells search engines where a page is in each language. `path` is its address without the language, such as
// "/privacy".
export const translationsOf = (path: string, current: Language) => ({
  canonical: `/${current}${path}`,
  languages: {
    ...Object.fromEntries(languages.map((language) => [language, `/${language}${path}`])),
    "x-default": path || "/", // shows the visitor's own: see server/pages.ts
  },
});
