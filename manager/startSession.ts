import { api } from "@/lib/api";
import type { Language } from "@/lib/languages";
import { signWithPasskey } from "@/lib/passkey";
import { sessionChanged } from "./tabs";

// Logs in with a passkey: the phone or the computer asks who it is. It has to start with a press on a button. The
// `language` of the page goes along, for the emails.
export async function logIn(language: Language) {
  const passkey = await signWithPasskey();
  await api("session", { method: "POST", data: { language, passkey } });
  sessionChanged();
}
