import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useEffect } from "react";
import { awayFromStickers } from "@/lib/sticker";
import Card from "@/manager/shared/Card";

// The card for whoever isn't in yet, on a page that looks like the rest of the site. `path` is the page it is on,
// "/manager" or "/signup". There is always a way on: to the other one of those two, or to the demo. `isIn` is for those
// who have logged in but get no further, and then the page looks like the manager's own.
type Props = { path: string; isIn?: boolean; children: ReactNode };
export default function Door({ path, isIn = false, children }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const links = {
    ...(path === "/signup"
      ? { "/manager": t("Account.login.title") }
      : { "/signup": t("SignUp.title") }),
    "/manager/demo": t("Account.demo"),
  };

  // Someone who scanned a sticker can get here from the links on that page.
  useEffect(() => {
    const address = awayFromStickers(location);
    if (address) location.replace(address);
  }, []);

  return (
    <Card
      home={`/${locale}`}
      path={path}
      isOnSite={!isIn}
      below={
        <p className="link-row">
          {Object.entries(links).map(([to, label]) => (
            <a key={to} className="easy-tap" href={`/${locale}${to}`}>
              {label}
            </a>
          ))}
        </p>
      }
    >
      {children}
    </Card>
  );
}
