import { useTranslations } from "next-intl";
import { linkTo } from "@/components/tags";

const TIP = "https://www.av.se/om-oss/kontakta-oss/tipsa-om-risker-i-arbetsmiljon/";

// Where to turn with what isn't for Uhoh. It is the same for all `stops` in lib/risks.ts. Someone may have come here as
// they are afraid to say it out loud, so the last way is one that doesn't ask for a name. There is no button: nobody
// gets any further. That nothing was sent comes early, or someone could think that the problem is reported.
export default function Stop() {
  const t = useTranslations("Report.stop");

  return (
    <>
      <p>
        <strong>{t("emergency")}</strong>
      </p>
      <p>{t("text")}</p>
      <p>{t.rich("tip", { tip: linkTo(TIP) })}</p>
    </>
  );
}
