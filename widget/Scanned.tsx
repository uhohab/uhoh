"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import useSWRImmutable from "swr/immutable";
import OtherLanguages from "@/components/OtherLanguages";
import Title from "@/components/Title";
import { isWorthRetrying } from "@/lib/api";
import { stickerSite } from "@/lib/company";
import { DEMO_ID, readSticker, type Sticker } from "@/lib/sticker";
import { useHash } from "@/lib/useHash";
import { useDemo } from "@/manager/demo/useDemo";
import Counts from "./Counts";
import DemoReport from "./DemoReport";
import Fixed from "./Fixed";
import Report from "./Report";
import layout from "./Report.module.css";
import styles from "./Scanned.module.css";
import { latestNotes, loadOrganization, sendReport } from "./send";

// What opens when someone scans the QR code: the widget, how many reports there are, and what has been fixed. Without
// one it's a demo, and so it is with the sticker from the demo of the manager's page. But where the stickers lead, the
// end of the link has got lost. With a demo there, someone could think that they have reported a real problem.
export default function Scanned() {
  const hash = useHash();
  if (hash === null) return <Late />; // the page is built before anyone has scanned anything
  const sticker = readSticker(hash.slice(1));
  const isDemo = hash ? sticker?.organization === DEMO_ID : location.origin !== stickerSite;
  if (isDemo) return <Demo />;
  return sticker ? <Real key={hash} sticker={sticker} /> : <Broken />;
}

// A phone can load a page that is still open again by itself, hours later and perhaps on the wifi at work, which would
// see that. So after the receipt, nothing of ours stays in the tab.
const leave = () => location.replace("about:blank");

// Without an answer from the server the widget shows all the same: the connection may be back when the report
// is ready. It only asks a few times. Otherwise a page that someone forgot to close could ask again on the wifi at work.
function Real({ sticker }: { sticker: Sticker }) {
  const { data: organization, error } = useSWRImmutable(sticker, loadOrganization, {
    shouldRetryOnError: isWorthRetrying,
    errorRetryCount: 4,
  });

  if (error?.status === 404) return <Broken />;
  return (
    <>
      <Report
        heading="h1"
        organization={sticker.organization}
        onSend={(id, contents) => sendReport(sticker, id, contents)}
        onLeave={leave}
      >
        <Links />
      </Report>
      {organization && (
        <>
          <Counts counts={organization.counts} />
          <Fixed notes={organization.notes} />
        </>
      )}
    </>
  );
}

function Broken() {
  return (
    <>
      <Message of="broken" role="alert" />
      <Links />
    </>
  );
}

// What is in the page before our code runs. It only shows if that takes long, or never happens: where the connection is
// bad, the page would be empty otherwise.
const Late = () => <Message of="late" className={styles.late} />;

type Props = ComponentProps<"div"> & { of: "broken" | "late" };
function Message({ of, className = "", ...props }: Props) {
  const t = useTranslations("Report");

  return (
    <div className={`${layout.card} ${styles.message} ${className}`} {...props}>
      <Title as="h1" of={`Report.${of}`} />
      <p>{t(`${of}.text`)}</p>
    </div>
  );
}

// Here the counts follow at once, so whoever tries the demo sees what they do.
function Demo() {
  const { reports, deleted } = useDemo();
  const fixed = reports.filter((report) => report.fixed).length;
  const notes = reports.filter(({ fixed, shared }) => fixed && shared).map(({ shared }) => shared!);

  return (
    <>
      <DemoReport heading="h1">
        <Links />
      </DemoReport>
      <Counts counts={{ open: reports.length - fixed, fixed, deleted }} />
      <Fixed notes={latestNotes(notes)} />
    </>
  );
}

// For those who want to know what happens to what they write or how accessible this is, or to read it in another
// language.
function Links() {
  const t = useTranslations("Report");
  const locale = useLocale();

  return (
    <p className={`link-row ${styles.links}`}>
      <a className="easy-tap" href={`/${locale}/privacy`}>
        {t("privacy")}
      </a>
      <a className="easy-tap" href={`/${locale}/accessibility`}>
        {t("accessibility")}
      </a>
      <OtherLanguages path="/report" />
    </p>
  );
}
