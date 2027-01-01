"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Button from "@/components/Button";
import SignUpButton from "@/components/SignUpButton";
import { termsDate } from "@/lib/company";
import { DEMO_ID } from "@/lib/sticker";
import { useHash } from "@/lib/useHash";
import { useWork } from "@/lib/useWork";
import Gone from "@/manager/Gone";
import Inside from "@/manager/Inside";
import Buttons from "@/manager/shared/Buttons";
import styles from "./DemoManager.module.css";
import { checkKey, demoServer, saveKey } from "./server";
import { useDemo } from "./useDemo";

const PATH = "/manager/demo";
const account = {
  organization: DEMO_ID,
  manager: "kim",
  terms: { version: termsDate, date: termsDate }, // so there is nothing new to accept
};

// The manager's page to try out, with examples and without a login. It is the real one, and Account.tsx gives it the
// real things. Keep the hint above it: without it, someone could think that the emails go out.
export default function DemoManager() {
  const t = useTranslations("Manager.demo");
  const unreadable = useTranslations("Manager.unreadable");
  const locale = useLocale();
  const router = useRouter();
  const demo = useDemo();
  const isRunning = useHash() !== null; // only then it is known what was saved, and if the address is the settings
  const [isGone, setIsGone] = useState(false);
  const [status, run] = useWork();
  const lostTexts = { danger: unreadable("danger"), place: unreadable("place") };

  const startOver = () => {
    demo.restart();
    location.reload(); // the settings remember what they have loaded
  };
  const leave = () => {
    demo.restart();
    setIsGone(true);
  };

  return (
    <>
      <aside className={styles.hint}>
        <div className="wrap">
          <p>{t("hint")}</p>
          {(demo.damaged || status === "failed") && <p role="alert">{t("storage")}</p>}
          <Buttons>
            <Button label={t("restart")} variant="line" onClick={() => run(startOver)} />
            <SignUpButton />
          </Buttons>
        </div>
      </aside>
      {isGone && <Gone path={PATH} />}
      {isRunning && !isGone && (
        <Inside
          key={demo.keys.publicKey} // a new key starts the page over, as in Account.tsx
          path={PATH}
          account={account}
          keys={demo.keys}
          server={demoServer(demo)}
          reports={demo.reports}
          deleted={demo.deleted}
          onChange={demo.change}
          onDelete={demo.remove}
          onAcceptTerms={() => {}}
          onCheckKey={(typed) => checkKey(demo, typed)}
          onSaveKey={(phrase, hasOldKey) => saveKey(demo, phrase, hasOldKey, lostTexts)}
          onLeave={leave}
          onLogOut={() => router.push(`/${locale}/manager`)}
          withNewLogin={(work) => work()}
        />
      )}
    </>
  );
}
