import { useLocale, useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import Button from "./Button";

// Leads to the page where people sign up, and is called the same as that page. Everything else goes to the button.
export default function SignUpButton(props: ComponentProps<typeof Button>) {
  const t = useTranslations("SignUp");
  const locale = useLocale();

  return <Button label={t("title")} href={`/${locale}/signup`} {...props} />;
}
