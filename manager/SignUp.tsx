"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import Door from "./Door";
import Join from "./Join";

// Where anyone starts an organization, with an email address, who they are and a passkey. The manager's page takes over
// from there, with the key and the sticker to print.
export default function SignUp() {
  const locale = useLocale();
  const router = useRouter();

  return (
    <Door path="/signup">
      <Join onDone={() => router.replace(`/${locale}/manager`)} />
    </Door>
  );
}
