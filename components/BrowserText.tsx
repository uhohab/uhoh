import { type Messages, NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

// Goes around what runs in the browser, and gives it only the `parts` of the language file that it needs. The rest of
// the text is already in the page, so sending it once more would only make phones wait.
type Props = { parts: (keyof Messages)[]; children: ReactNode };
export default async function BrowserText({ parts, children }: Props) {
  const messages = await getMessages();
  const needed = Object.fromEntries(parts.map((part) => [part, messages[part]]));
  return <NextIntlClientProvider messages={needed}>{children}</NextIntlClientProvider>;
}
