// One line for each thing worth knowing. The names are from OWASP's list for security logs where it has one, and
// docs/security.md has all of them. Never a name, an address or anything that someone wrote. The errors are the ones to
// get an alert about.
const write =
  (level: "info" | "warn" | "error") =>
  (event: string, details: object = {}) =>
    console[level](JSON.stringify({ event, ...details }));

export const log = { info: write("info"), warn: write("warn"), error: write("error") };

// Who did it, or whose login it was: only their random IDs. Nothing if it isn't a manager.
export type Who = { id?: string | null; organization: string };
export const who = (manager?: Who | null) =>
  manager ? { manager: manager.id, organization: manager.organization } : {};

// For errors we didn't expect: what kind, and where in our code. Never the message, as it could hold what someone
// wrote.
export const logCrash = ({ name, stack }: Error) =>
  log.error("sys_crash", { name, at: stack?.match(/^\s*at .*/m)?.[0].trim() });
