import { type ReactNode, useEffect, useRef } from "react";
import styles from "./View.module.css";

// One screen of the widget. When it appears it takes the focus, so keyboards and screen readers follow
// along. Not the first time: opening the page must not move the focus. The page only moves if the screen begins above
// the window, as it can after a longer one.
type Props = { name: string; isCurrent: boolean; children: ReactNode };
export default function View({ name, isCurrent, children }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const wasCurrent = useRef(isCurrent);

  useEffect(() => {
    if (isCurrent && !wasCurrent.current) {
      element.current!.focus({ preventScroll: true });
      if (element.current!.getBoundingClientRect().top < 0) element.current!.scrollIntoView();
    }
    wasCurrent.current = isCurrent;
  }, [isCurrent]);

  return (
    <div
      ref={element}
      className={styles.view}
      role="group"
      aria-label={name}
      data-current={isCurrent}
      tabIndex={-1}
    >
      {children}
    </div>
  );
}
