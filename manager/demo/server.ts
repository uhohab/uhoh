import { cleanPhrase, keysFromPhrase } from "../../lib/phrase.ts";
import { newSecret } from "../../lib/seal.ts";
import type { Opened } from "../reports/changes.ts";
import { openReport, type Opener, type Saved } from "../reports/openReport.ts";
import type { Server } from "../settings/server.ts";
import type { Demo } from "./data.ts";

const opened = Date.now();
const before = (minutes: number) => opened - minutes * 60_000;

// What answers the settings in the demo: the same functions as in manager/settings/server.ts, but everything stays in
// the visitor's own browser. No emails go out, no passkey is made, and whoever opens the invite gets to the demo.
//
// `latest` gives what is saved, and `update` changes it: see useDemo.ts.
export type Store = {
  latest: () => Demo;
  update: (changesTo: (data: Demo) => Partial<Demo> | undefined) => void;
};
export function demoServer({ latest, update }: Store): Server {
  const without = (list: "managers" | "invites" | "passkeys", id: string) =>
    update((data) => ({ [list]: data[list].filter((one) => one.id !== id) }));

  return {
    readReports: async () => ({ reports: [...latest().reports] }),

    managers: async () => latest().managers,
    removeManager: async (id) => {
      without("managers", id);
      update(() => ({ invites: [] })); // they may have one for themselves
    },
    invites: async () => latest().invites,
    invite: async () => {
      const id = crypto.randomUUID();
      update(({ managers, invites }) => {
        const by = managers.find(({ isYou }) => isYou)!.email;
        return { invites: [...invites, { id, by, made: Date.now() }] };
      });
      return { id, link: `${location.origin}/manager/demo#${newSecret()}` };
    },
    removeInvite: async (id) => without("invites", id),

    passkeys: async () => latest().passkeys,
    addPasskey: async () => {
      const added = { id: crypto.randomUUID(), made: Date.now(), isThis: false };
      update(({ passkeys }) => ({ passkeys: [...passkeys, added] }));
    },
    removePasskey: async (id) => without("passkeys", id),

    logins: async () =>
      latest().logins.map(({ isThis, began, used }) => ({
        isThis,
        began: before(began),
        used: before(used),
      })),
    endOtherLogins: async () =>
      update(({ logins }) => ({ logins: logins.filter(({ isThis }) => isThis) })),

    saveCustomer: async () => {}, // not even here: it may be who they really are
  };
}

// The key works as the real one does: see manager/key/keys.ts. Only the words of the one in use will do.
export async function checkKey({ latest }: Store, typed: string) {
  const { publicKey } = await keysFromPhrase(cleanPhrase(typed));
  if (publicKey !== latest().keys.publicKey) throw new Error("Another key");
  return true;
}

// Whoever has lost the old key can't read the reports from before, so their words go. They are opened without a key,
// and then they look the same as on the real page. `texts` are what it says instead.
export async function saveKey(
  { latest, update }: Store,
  phrase: string,
  hasOldKey: boolean | undefined,
  texts: Pick<Opened, "danger" | "place">,
) {
  const { publicKey } = await keysFromPhrase(phrase);
  const lose = ({ id, fixed, comments, shared }: Opened) => {
    const isUntouched = fixed === false && !comments.length && !shared;
    const state = isUntouched ? null : "";
    return openReport(
      { keys: { pairs: [] }, unreadable: texts } as unknown as Opener,
      { id, version: state, sealed: "", state } as Saved,
    );
  };
  const reports = hasOldKey ? latest().reports : await Promise.all(latest().reports.map(lose));
  const noteSecret = hasOldKey ? latest().keys.noteSecret : newSecret();
  update(() => ({ reports, keys: { publicKey, noteSecret } }));
}
