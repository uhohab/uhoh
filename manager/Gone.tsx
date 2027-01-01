import { useLocale, useTranslations } from "next-intl";
import Button from "@/components/Button";
import { focusOnce } from "@/lib/focusOnce";
import Card from "@/manager/shared/Card";

// When everything that the organization had has been deleted. `path` is the page it was on.
export default function Gone({ path }: { path: string }) {
  const t = useTranslations("Settings.leave.done");
  const locale = useLocale();

  return (
    <Card path={path}>
      <h1 ref={focusOnce} tabIndex={-1}>
        {t("title")}
      </h1>
      <p role="status">{t("text")}</p>
      <Button label={t("button")} href={`/${locale}`} />
    </Card>
  );
}
