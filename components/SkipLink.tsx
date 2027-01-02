"use client";

import type { MouseEvent } from "react";
import Button from "./Button";
import styles from "./SkipLink.module.css";

// For keyboards and screen readers: the first thing Tab reaches, and hidden until then. It leads past the header, to
// what has the id "main".
//
// It moves the focus there itself. A jump to #main would take the place of what the address ends with, and on the page
// where people log in that is their invite.
export default function SkipLink({ label }: { label: string }) {
  const skip = (event: MouseEvent) => {
    event.preventDefault();
    const main = document.getElementById("main")!;
    main.tabIndex = -1; // only for now, or a click on plain text would move the focus there too
    main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
    main.focus({ preventScroll: true });
    main.scrollIntoView();
  };

  return (
    <div className={styles.skip}>
      <Button label={label} href="#main" onClick={skip} />
    </div>
  );
}
