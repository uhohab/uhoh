import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import Button from "@/components/Button";
import Check from "@/components/Check";
import Form from "@/components/Form";
import { useDocumentLinks } from "@/components/tags";
import { termsDate } from "@/lib/company";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import type { Terms } from "@/server/terms";
import styles from "./NewTerms.module.css";
import Buttons from "./shared/Buttons";

// Asks for a yes to our terms when they have changed since someone here accepted them. Until then the old ones apply, so
// nothing else has to wait for it: something urgent may have been reported. `accepted` is what they have said yes to,
// as in server/terms.ts. `onAccept` throws if it wasn't saved.
type Props = { accepted: Terms | null; onAccept: () => unknown };
export default function NewTerms({ accepted, onAccept }: Props) {
  const t = useTranslations("NewTerms");
  const signUp = useTranslations("SignUp");
  const links = useDocumentLinks({ target: "_blank" }); // so what they have typed here stays
  const title = useId();
  const [isDone, setIsDone] = useState(false);
  const [status, run] = useWork();

  const accept = async () => {
    if (await run(onAccept)) setIsDone(true);
  };

  if (!isDone && accepted?.version === termsDate) return null;
  return (
    <aside className={styles.news} aria-labelledby={isDone ? undefined : title}>
      <div className="wrap">
        {isDone ? (
          <p ref={focusOnce} tabIndex={-1}>
            {t("done")}
          </p>
        ) : (
          <Form onSubmit={accept}>
            <h2 id={title}>{t("title")}</h2>
            <p>{`${t("news")} ${t("until")}`}</p>
            <Check>{signUp.rich("accept", links)}</Check>
            {status === "failed" && <p role="alert">{t("failed")}</p>}
            <Buttons disabled={status === "busy"}>
              <Button label={t("button")} type="submit" />
            </Buttons>
          </Form>
        )}
      </div>
    </aside>
  );
}
