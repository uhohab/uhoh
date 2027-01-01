"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { linkTo } from "@/components/tags";
import type { Heading } from "@/components/Title";
import { DEMO_ID } from "@/lib/sticker";
import { useDemo } from "@/manager/demo/useDemo";
import styles from "./DemoReport.module.css";
import Report from "./Report";
import { pretendToSend } from "./send";

// The widget to try out, on the start page and at /report without a code. It is the real one, and only pretends to
// send. Keep the hint under it: without it, someone could think they have reported a real problem.
type Props = { heading?: Heading; children?: ReactNode };
export default function DemoReport({ heading, children }: Props) {
  const t = useTranslations("Report.demo");
  const locale = useLocale();
  const { add } = useDemo();

  return (
    <Report
      heading={heading}
      organization={DEMO_ID}
      onSend={(id, contents) => pretendToSend(add, id, contents)}
    >
      <p className={styles.hint}>
        {t.rich("hint", {
          manager: linkTo(`/${locale}/manager/demo`),
        })}
      </p>
      {children}
    </Report>
  );
}
