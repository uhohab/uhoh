import { site, stickerSite } from "./company.ts";

// The QR code on the sticker is a link to /report#ID.KEY.SECRET. Browsers never send what comes after # to a server.
// The page shows ours the ID and the KEY, which it has already, and never the SECRET.
// - ID is the organization: random, and never its name.
// - KEY locks the reports. It is on the sticker, so nobody who takes over our server can swap it for their own.
// - SECRET opens the public notes. They are for those who have seen the sticker, and nobody else.
//
// Letters that are easily mixed up are left out of the ID: I, L, O and U.
export const ID = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
export const PUBLIC_KEY = /^B[\w-]{86}$/;
export const SECRET = /^[\w-]{43}$/;

// The organization in both demos. A real one gets the same once in a trillion times.
export const DEMO_ID = "7K4M-92XF";

export type Sticker = { organization: string; publicKey: string; noteSecret: string };

// `origin` is where the manager is. On your own computer the sticker leads there too.
export const stickerLink = (origin: string, { organization, publicKey, noteSecret }: Sticker) =>
  `${origin === site ? stickerSite : origin}/report#${organization}.${publicKey}.${noteSecret}`;

// Nobody logs in at the address of the stickers: it goes through someone else, and passkeys only work on the site.
// Gives the same page on the site, or null for whoever is somewhere else already.
export const awayFromStickers = ({ origin, pathname, hash }: URL | Location) =>
  origin === stickerSite ? `${site}${pathname}${hash}` : null;

// What the link holds after #, or null if it isn't one of ours.
export function readSticker(text: string): Sticker | null {
  const [organization, publicKey, noteSecret, ...rest] = text.split(".");
  const isValid =
    !rest.length && ID.test(organization) && PUBLIC_KEY.test(publicKey) && SECRET.test(noteSecret);
  return isValid ? { organization, publicKey, noteSecret } : null;
}
