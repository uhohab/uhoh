import type { ComponentProps, ElementType, ReactNode } from "react";
import styles from "./Button.module.css";

// Every button on the site, and everything that looks like one. With an `href` it is a link.
// `variant` is "accent" (yellow) or "line" (outlined). Without it the button is dark.
// `icon` replaces the text and makes the button square. Screen readers still get the `label`.
// `size` is "small" in the header, where the button shrinks to fit on a phone.
// `as` is for something that only looks like a button: <Button as="span" ... />.
// When someone reloads a page, Firefox would remember if the button was disabled: `autoComplete` says not to.
// Everything else, such as `onClick` or `disabled`, goes to the element itself.
//
// The links are plain <a>, not next/link: that one loads the other pages in advance, and few visitors go there.
type Props = ComponentProps<"button"> & {
  as?: "span";
  label?: string;
  icon?: ReactNode;
  variant?: "accent" | "line";
  size?: "small";
  href?: string;
};
export default function Button({ as, label, icon, variant, size, ...props }: Props) {
  const Element = (as ?? (props.href ? "a" : "button")) as ElementType;

  return (
    <Element
      className={`easy-tap ${styles.button}`}
      type={Element === "button" ? "button" : undefined}
      autoComplete={Element === "button" ? "off" : undefined}
      aria-label={icon ? label : undefined}
      data-variant={variant}
      data-size={size}
      data-square={Boolean(icon)}
      {...props}
    >
      {icon ?? label}
    </Element>
  );
}
