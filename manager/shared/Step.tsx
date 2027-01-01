import { useTranslations } from "next-intl";
import { type ComponentProps, type ReactNode, useState } from "react";
import Button from "@/components/Button";
import Check from "@/components/Check";
import Form from "@/components/Form";
import Input from "@/components/Input";
import type { Part } from "@/i18n/request";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import Buttons from "./Buttons";

// One question in a card. `of` is the part of the language files with its words, such as "Account.code". `onSubmit`
// gets the answer, and throws if it won't do. `initial` is what the field holds from the start: the answer from before,
// for those who come back. `more` is for other fields, below it. `confirm` is something they have to say yes to as
// well. Everything else goes to the field, and `children` stand beside the button.
//
// Without a field, with `hasField` as false, there is only the button to press. `values` are what the code puts into
// the name of the field and the text about what went wrong.
export type Question = Part<"title" | "text" | "failed" | "button">;
type Props = Omit<ComponentProps<typeof Input>, "label" | "onSubmit"> & {
  of: Question;
  onSubmit: (answer: string) => unknown;
  initial?: string;
  hasField?: boolean;
  more?: ReactNode;
  confirm?: ReactNode;
  values?: Record<string, string | number>;
};
export default function Step({
  of,
  onSubmit,
  initial = "",
  hasField = true,
  more,
  confirm,
  values,
  children,
  ...field
}: Props) {
  const t = useTranslations(of as "Account.code");
  const [value, setValue] = useState(initial);
  const [status, run] = useWork();

  return (
    <Form onSubmit={() => run(() => onSubmit(value.trim()))}>
      <h1 ref={hasField ? undefined : focusOnce} tabIndex={hasField ? undefined : -1}>
        {t("title")}
      </h1>
      <p>{t("text")}</p>
      {hasField && (
        <Input
          ref={focusOnce}
          label={t("label", values)}
          required
          value={value}
          onChange={setValue}
          {...field}
        />
      )}
      {more}
      {confirm && <Check defaultChecked={initial !== ""}>{confirm}</Check>}
      {status === "failed" && <p role="alert">{t("failed", values)}</p>}
      <Buttons disabled={status === "busy"}>
        <Button label={t("button")} type="submit" />
        {children}
      </Buttons>
    </Form>
  );
}
