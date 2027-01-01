import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";
import { fallback, languages } from "./lib/languages.ts";
import pkg from "./package.json" with { type: "json" };

// The site is built into plain files, in out/. So there is no Next.js server on the internet that has to be kept safe.
// Its security headers are in public/_headers and scripts/lock-pages.ts.

const site: NextConfig = {
  output: "export",
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
  images: { unoptimized: true },
  // Next.js makes up a new one for each build. Always the same one, and the same code gives the same files, so anyone
  // can compare the site with the code: see scripts/compare-site.ts.
  generateBuildId: () => "uhoh",
  // Otherwise it looks for the top folder by itself, and takes one further up if there is a package-lock.json there.
  // Then the files get other names.
  turbopack: { root: import.meta.dirname },
  // Otherwise `next dev` writes a file with instructions for AI tools. `npm audit` tells us about updates.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

// While you develop, there is no server in front of the pages. So Next.js does what server/pages.ts does for real: an
// address without a language shows the page in the visitor's own.
const page = `/:page((?!api/|_|.*\\.|(?:${languages.join("|")})(?:/|$)).*)`;
const inTheirLanguage = languages.map((language) => ({
  source: page,
  has: [{ type: "header" as const, key: "accept-language", value: `${language}.*` }],
  destination: `/${language}/:page`,
}));

// Requests to /api go on to our own server, which `npm run dev` starts too.
const development: NextConfig = {
  ...site,
  output: undefined,
  rewrites: () => [
    { source: "/api/:path*", destination: "http://127.0.0.1:8787/api/:path*" },
    ...inTheirLanguage,
    { source: page, destination: `/${fallback}/:page` },
  ],
};

const withText = createNextIntlPlugin(); // reads i18n/request.ts

export default function config(phase: string) {
  return withText(phase === PHASE_DEVELOPMENT_SERVER ? development : site);
}
