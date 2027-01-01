import type { ReactNode } from "react";
import Logo from "@/components/Logo";
import styles from "./Card.module.css";
import Page from "./Page";
import layout from "./Page.module.css";

// One card in the middle of the page, for one thing at a time. `below` stands under the card. `home` and `path` are for
// Page.tsx.
type Props = { home?: string; path?: string; children: ReactNode; below?: ReactNode };
export default function Card({ home, path, children, below }: Props) {
  return (
    <Page home={home} path={path}>
      <main className={styles.main}>
        <div className={`${layout.panel} ${styles.card}`}>
          <Logo href={home} />
          {children}
        </div>
        {below}
      </main>
    </Page>
  );
}
