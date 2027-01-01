"use client";

import { type FocusEvent, type ReactNode, useEffect, useRef, useState } from "react";
import Button from "./Button";
import { Bars, Close } from "./Icons";
import styles from "./Menu.module.css";

// The main menu. `children` are its links or buttons, as list items. On narrow screens they hide in a panel that
// a button opens. That button comes right before them, so Tab goes from it into the open panel.
// `label` and `button` are what screen readers call the menu and the button.
type Props = { label: string; button: string; children: ReactNode };
export default function Menu({ label, button: buttonLabel, children }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // While the panel is open: close it on Escape, on a click on something in it, and on a press outside.
  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const listen = <Name extends keyof DocumentEventMap>(
      type: Name,
      handler: (event: DocumentEventMap[Name]) => void,
    ) => document.addEventListener(type, handler, { signal: controller.signal });

    listen("keydown", ({ key }) => {
      if (key !== "Escape") return;
      setIsOpen(false);
      button.current!.focus();
    });
    listen("click", ({ target }) => {
      if ((target as Element).closest("li")) setIsOpen(false);
    });
    // Not "click": iPhones don't send that when someone taps plain text or empty space.
    listen("pointerdown", ({ target }) => {
      if (!nav.current!.contains(target as Node)) setIsOpen(false);
    });
    return () => controller.abort();
  }, [isOpen]);

  // Tabbing out of the menu closes it too.
  const onBlur = ({ relatedTarget }: FocusEvent) => {
    if (relatedTarget && !nav.current!.contains(relatedTarget)) setIsOpen(false);
  };

  return (
    <nav ref={nav} className={styles.nav} aria-label={label} onBlur={onBlur}>
      <div className={styles.toggle}>
        <Button
          ref={button}
          label={buttonLabel}
          icon={isOpen ? <Close /> : <Bars />}
          variant="line"
          size="small"
          aria-expanded={isOpen}
          aria-controls="menu"
          onClick={() => setIsOpen(!isOpen)}
        />
      </div>
      <ul id="menu" className={styles.links} data-open={isOpen}>
        {children}
      </ul>
    </nav>
  );
}
