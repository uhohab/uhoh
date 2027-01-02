import type { ReactNode } from "react";
import Logo from "@/components/Logo";
import Frame from "@/sections/Frame";
import styles from "./Card.module.css";
import Page from "./Page";
import layout from "./Page.module.css";

// One card in the middle of the page, for one thing at a time. `below` stands under the card. `home` and `path` are for
// Page.tsx. With `isOnSite` the header and the footer of the site are around it instead, and the logo is in that header.
type Props = {
  home?: string;
  path?: string;
  isOnSite?: boolean;
  children: ReactNode;
  below?: ReactNode;
};
export default function Card({ home, path, isOnSite = false, children, below }: Props) {
  const card = (
    <>
      <div className={`${layout.panel} ${styles.card}`}>
        {!isOnSite && <Logo href={home} />}
        {children}
      </div>
      {below}
    </>
  );

  if (isOnSite)
    return (
      <div className={layout.page}>
        <Frame path={path} className={`${layout.tool} ${styles.main}`} target="_blank">
          {card}
        </Frame>
      </div>
    );
  return (
    <Page home={home} path={path}>
      <main className={styles.main}>{card}</main>
    </Page>
  );
}
