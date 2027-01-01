import { api } from "../../lib/api.ts";
import { type Customer, lockCustomer } from "../../lib/customers.ts";
import { makePasskey } from "../../lib/passkey.ts";
import type { Opened } from "../reports/changes.ts";

type Manager = { id: string; email: string; isYou: boolean };
type Invite = { id: string; by: string | null; made: number };
type Passkey = { id: string; made: number; isThis: boolean };
type Login = { isThis: boolean; began: number; used: number };
type ReadReports = (options?: { exporting?: boolean }) => Promise<{ reports: Opened[] }>;

// What the settings ask our server. The demo has the same functions in manager/demo/server.ts, and they answer from the
// visitor's own browser. demo.test.ts compares the two.
//
// `readReports` reads all reports and opens them: see useReadReports in reports/useReports.ts.
export type Server = ReturnType<typeof serverFor>;
export function serverFor(organization: string, readReports: ReadReports) {
  const ask = <Answer = void>(path: string, method?: string, data?: object) =>
    api<Answer>(`manager/${path}`, { method, data, organization });

  return {
    readReports,

    managers: () => ask<Manager[]>("managers"),
    removeManager: (id: string) => ask(`managers/${id}`, "DELETE"),
    invites: () => ask<Invite[]>("invites"), // the ones that nobody has used yet
    // The link for someone new. Throws with the status 429 if there is no room for more.
    invite: async () => {
      const { id, token } = await ask<{ id: string; token: string }>("invites", "POST");
      return { id, link: `${location.origin}/manager#${token}` };
    },
    removeInvite: (id: string) => ask(`invites/${id}`, "DELETE"),

    passkeys: () => ask<Passkey[]>("passkeys"),
    // `who` is whom it is for: see lib/passkey.ts.
    addPasskey: async (who: Parameters<typeof makePasskey>[0]) =>
      ask("passkeys", "POST", { passkey: await makePasskey(who) }),
    removePasskey: (id: string) => ask(`passkeys/${id}`, "DELETE"),

    logins: () => ask<Login[]>("logins"),
    endOtherLogins: () => ask("logins", "DELETE"),

    saveCustomer: async (who: Customer) =>
      ask("customer", "PUT", { customer: await lockCustomer(who) }),
  };
}
