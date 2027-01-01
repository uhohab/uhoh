import { useTranslations } from "next-intl";
import Image from "next/image";
import type { ReactNode } from "react";
import Button from "@/components/Button";
import { ArrowLeft } from "@/components/Icons";
import Logo from "@/components/Logo";
import Organization from "@/components/Organization";
import Title, { type Heading } from "@/components/Title";
import { version } from "@/lib/version";
import done from "@/public/widget/done.svg";
import ring from "@/public/widget/spinner.svg";
import Before from "./Before";
import CrayonBar from "./CrayonBar";
import Danger from "./Danger";
import Place from "./Place";
import styles from "./Report.module.css";
import Risk from "./Risk";
import Slip from "./Slip";
import Stop from "./Stop";
import { type Send, useReport } from "./useReport";
import View from "./View";
import When from "./When";

// The product: what to know first, what you have noticed, how bad it could get, where it is and if it can wait, then a
// look at what will be sent, and a receipt. It brings its own card and logic, so it works anywhere. DemoReport.tsx is the
// same thing for trying out.
//
// `heading` is the level of its headings: "h1" where the widget is the whole page. `organization` is the ID from the
// QR code that was scanned, `onSend` sends the report, `onLeave` is for when they have sent it and look at something
// else, and `children` stand under the card. Nothing here says whether it is the demo, so the two can't look different:
// demo.test.ts sees to that.
type Props = {
  heading?: Heading;
  organization: string;
  onSend: Send;
  onLeave?: () => void;
  children: ReactNode;
};
export default function Report({ heading = "h3", organization, onSend, onLeave, children }: Props) {
  const t = useTranslations("Report");
  const { screen, finished, total, answers, contents, isSent, isResting, problem, ...go } =
    useReport(organization, onSend, onLeave);

  const review = problem ? (`failed.${problem}` as const) : "check"; // one screen, before and after a failed try
  const outcome = isSent ? "sent" : "sending";

  return (
    <div className={styles.report} role="group" aria-label={t("name")}>
      <div className={styles.card}>
        <div className={styles.top}>
          {/* There is no way back from these. */}
          {screen === "before" || screen === "outcome" || problem === "unsure" ? (
            <Logo />
          ) : (
            <Button label={t("back")} icon={<ArrowLeft />} variant="line" onClick={go.back} />
          )}
          <Organization id={organization} />
        </div>

        <CrayonBar
          share={finished / total}
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={finished}
        />

        <div className={styles.views} data-resting={isResting}>
          <View name={t("before.title")} isCurrent={screen === "before"}>
            <Title as={heading} of="Report.before" />
            <Before hasRead={answers.hasRead} onChange={go.change} onNext={go.next} />
          </View>

          <View name={t("danger.title")} isCurrent={screen === "danger"}>
            <Title as={heading} of="Report.danger" />
            <Danger typed={answers.danger} onChange={go.change} onNext={go.next} />
          </View>

          <View name={t("risk.title")} isCurrent={screen === "risk"}>
            <Title as={heading} of="Report.risk" />
            <Risk chosen={answers.risk} onChoose={go.choose} />
          </View>

          <View name={t("stop.title")} isCurrent={screen === "stop"}>
            <Title as={heading} of="Report.stop" />
            <Stop />
          </View>

          <View name={t("place.title")} isCurrent={screen === "place"}>
            <Title as={heading} of="Report.place" />
            <Place typed={answers.place} onChange={go.change} onNext={go.next} />
          </View>

          <View name={t("when.title")} isCurrent={screen === "when"}>
            <Title as={heading} of="Report.when" />
            <When chosen={answers.when} onChoose={go.choose} />
          </View>

          <View name={t(`${review}.title`)} isCurrent={screen === "check"}>
            <Title as={heading} of={`Report.${review}`} />
            {problem && <p role="alert">{t(`failed.${problem}.text`)}</p>}
            <Slip contents={[...contents, { label: t("check.name"), value: t("check.none") }]} />
            <Button
              label={t(problem ? "failed.button" : "check.button")}
              variant="accent"
              onClick={go.send}
            />
          </View>

          <View name={t(`${outcome}.title`)} isCurrent={screen === "outcome"}>
            <div className={styles.outcome} role="status">
              <div className={styles.stamp} data-done={isSent}>
                <Image
                  className={screen === "outcome" && !isSent ? "spin" : undefined}
                  src={ring}
                  alt=""
                  loading="eager"
                />
                <Image src={done} alt="" loading="eager" />
              </div>
              <Title as={heading} of={`Report.${outcome}`} />
              {isSent && <p>{t(`sent.${answers.when!}`)}</p>}
            </div>
            {isSent && <Button label={t("sent.button")} variant="line" onClick={go.restart} />}
          </View>
        </div>

        <p className={styles.version}>{version}</p>
      </div>
      {children}
    </div>
  );
}
