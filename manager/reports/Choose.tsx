import { useTranslations } from "next-intl";
import { useState } from "react";
import Button from "@/components/Button";
import { focusOnce } from "@/lib/focusOnce";
import { useWork } from "@/lib/useWork";
import Ask from "@/manager/shared/Ask";
import Buttons from "@/manager/shared/Buttons";
import type { Opened } from "./changes";
import styles from "./Choose.module.css";

// For deleting many reports at once, such as junk from someone who has got hold of the sticker. `marked` are the chosen
// ones, or null when nobody is choosing, and `hidden` how many of them the filters hide. `onDelete` throws if any of
// them are left.
type Props = {
  marked: Opened[] | null;
  hidden: number;
  onStart: () => void;
  onAll: () => void;
  onStop: () => void;
  onDelete: () => unknown;
};
export default function Choose({ marked, hidden, onStart, onAll, onStop, onDelete }: Props) {
  const t = useTranslations("Manager");
  const [isAsking, setIsAsking] = useState(false);
  const [isBack, setIsBack] = useState(false); // from the question, with nothing or not everything deleted
  const [status, run] = useWork();
  const isChoosing = marked !== null;
  const count = marked?.length ?? 0;

  const ask = () => {
    setIsBack(false);
    setIsAsking(true);
  };

  const goBack = () => {
    setIsAsking(false);
    setIsBack(true);
  };

  const remove = async () => {
    if (await run(onDelete)) setIsAsking(false);
    else goBack();
  };

  return (
    <div className={styles.choose}>
      {isChoosing && (
        <p role="status">
          {/* In one piece. With two, a browser that translates the page would never change the count. */}
          {`${t("choose.count", { count })} ${hidden ? t("choose.hidden", { count: hidden }) : ""}`}
        </p>
      )}
      {isChoosing && status === "failed" && <p role="alert">{t("choose.failed")}</p>}
      {isAsking && count > 0 ? (
        <Ask
          title={t("choose.ask", { count })}
          text={t("choose.text")}
          confirm={t("choose.confirm", { count })}
          disabled={status === "busy"}
          onConfirm={remove}
          onCancel={goBack}
        />
      ) : (
        <Buttons>
          {/* The same button all the time, so it keeps the focus. */}
          <Button
            ref={isBack ? focusOnce : undefined}
            label={t(isChoosing ? "cancel" : "choose.start")}
            variant="line"
            onClick={isChoosing ? onStop : onStart}
          />
          {isChoosing && (
            <>
              <Button label={t("choose.all")} variant="line" onClick={onAll} />
              <Button label={t("choose.button")} disabled={!count} onClick={ask} />
            </>
          )}
        </Buttons>
      )}
    </div>
  );
}
