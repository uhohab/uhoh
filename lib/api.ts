import { setClock } from "./clock.ts";

const PATIENCE = 30_000; // milliseconds

type Options = { method?: string; data?: object; organization?: string; anonymous?: boolean };
export type ApiError = Error & { status?: number };

// A request to our server. Gives what it answers, or throws an error, which has the `status` if there was an
// answer at all. With `anonymous`, the browser leaves out the cookie that shows who is logged in. It also gives up
// after a while, as a phone on bad wifi could wait for minutes. The managers' lists may take longer than that.
export async function api<Answer = null>(
  path: string,
  { method = "GET", data, organization, anonymous = false }: Options = {},
) {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: {
      ...(data && { "Content-Type": "application/json" }),
      ...(organization && { "X-Organization": organization }),
    },
    body: data && JSON.stringify(data),
    credentials: anonymous ? "omit" : "same-origin",
    cache: "no-store",
    signal: anonymous ? AbortSignal.timeout(PATIENCE) : undefined,
  });
  setClock(response.headers.get("Date"));
  if (!response.ok) throw Object.assign(new Error("Refused"), { status: response.status });
  return (response.status === 204 ? null : response.json()) as Promise<Answer>;
}

// Retry a network failure (no response) or a server error.
export const isWorthRetrying = ({ status }: ApiError) => status === undefined || status >= 500;
