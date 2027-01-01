// Runs after every build. The pages hold code and fonts that others have made, and their licenses want to come along.
// So this puts them all in one file on the site, /licenses.txt. It lists every package that we don't only use to build
// and test, even if just a part of it ends up in the pages.
//
// scripts/fonts.txt is the license of the fonts in app/[locale]/layout.tsx, as they don't come from npm. Change it if
// they change.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const LICENSE = /^(licen[cs]e|copying|notice)/i;

const read = (file: string) => readFile(file, "utf8");

type Package = {
  version: string;
  license: string;
  dev?: boolean;
  optional?: boolean;
  devOptional?: boolean;
  peer?: boolean;
};
async function textOf([folder, { version, license }]: [string, Package]) {
  const files = (await readdir(folder)).filter((file) => LICENSE.test(file)).sort();
  const texts = await Promise.all(files.map((file) => read(join(folder, file))));
  return [`${folder.split("node_modules/").at(-1)} ${version} (${license})`, ...texts];
}

const { packages } = JSON.parse(await read("package-lock.json"));
const used = Object.entries<Package>(packages).filter(
  ([folder, { dev, optional, devOptional, peer }]) =>
    folder && !dev && !optional && !devOptional && !peer,
);
const fonts = ["The fonts", await read("scripts/fonts.txt")];
const all = [fonts, ...(await Promise.all(used.map(textOf)))];
const text = all.map((parts) => parts.map((part) => part.trim()).join("\n\n"));
await writeFile("out/licenses.txt", `${text.join(`\n\n${"-".repeat(80)}\n\n`)}\n`);
console.log(`Added the licenses of ${used.length} packages`);
