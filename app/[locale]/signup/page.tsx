import { getLocale, getTranslations } from "next-intl/server";
import BrowserText from "@/components/BrowserText";
import { translationsOf } from "@/lib/languages";
import SignUp from "@/manager/SignUp";

export async function generateMetadata() {
  const t = await getTranslations("SignUp");
  return { title: t("title"), alternates: translationsOf("/signup", await getLocale()) };
}

// Where anyone starts for free.
export default function SignUpPage() {
  return (
    <BrowserText parts={["Header", "Nav", "Footer", "SignUp", "Account", "Fields"]}>
      <SignUp />
    </BrowserText>
  );
}
