// What time it is, by our server's clock. The one in a phone or a computer can be hours wrong: then a login would seem
// to be over as soon as it began, and a report would get a date that stands out. Each answer from the server says what
// time it is there, and in between this counts from that. In the server itself it is just the time.
let ahead = 0; // milliseconds that the server's clock is ahead of the one here

export const now = () => Date.now() + ahead;

// `date` is the header with that name, or null without one.
export function setClock(date: string | null) {
  const time = Date.parse(date!);
  if (time) ahead = time - Date.now();
}
