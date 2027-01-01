import { useLocale, useTranslations } from "next-intl";
import type { Dispatch, Ref, SetStateAction } from "react";
import Input from "@/components/Input";
import { linkTo, useDocumentLinks } from "@/components/tags";
import type { nobody } from "@/lib/customers";

// Who the customer is, and why we ask. `value` is as `nobody` in lib/customers.ts, and `onChange` gets what makes a new
// one of it, as several fields can change at once. The `ref` goes to the first field.
type Who = typeof nobody;
type Props = {
  ref?: Ref<HTMLInputElement>;
  value: Who;
  onChange: Dispatch<SetStateAction<Who>>;
};
export default function CustomerFields({ ref, value, onChange }: Props) {
  const t = useTranslations("SignUp");
  const locale = useLocale().toUpperCase();
  const law = linkTo(
    `https://eur-lex.europa.eu/legal-content/${locale}/TXT/?uri=CELEX:32016R0679`,
    { target: "_blank" }, // so what they have typed here stays
  );
  const links = useDocumentLinks({ target: "_blank" });
  const field = (name: keyof Who) => ({
    required: true,
    maxLength: 200,
    value: value[name],
    onChange: (text: string) => onChange((before) => ({ ...before, [name]: text })),
  });

  return (
    <>
      <p>{t.rich("locked", { law, ...links })}</p>
      <Input ref={ref} label={t("name")} autoComplete="organization" {...field("name")} />
      <Input
        label={t("address")}
        help={t("addressHelp")}
        autoComplete="off"
        {...field("address")}
      />
      <Input label={t("person")} autoComplete="name" {...field("person")} />
      <Input label={t("position")} autoComplete="organization-title" {...field("position")} />
    </>
  );
}
