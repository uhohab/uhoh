import Image from "next/image";
import missing from "@/public/art/missing.svg";
import report from "@/public/art/report.svg";
import scan from "@/public/art/scan.svg";
import sit from "@/public/art/sit.svg";
import talk from "@/public/art/talk.svg";
import team from "@/public/art/team.svg";
import styles from "./Art.module.css";

// The hand-drawn scenes, by name.
// `scan` has white lines, so it needs a dark background, and `missing` has white paper, for a yellow one.
const scenes = { missing, report, scan, sit, talk, team };

// A box with a scene standing at the bottom. `className` gives the box its size and background.
// The drawings are decorative, so they have no alt text. They load at once, so they don't pop in
// while scrolling, but with low priority, so the top of the page comes first.
type Props = { name: keyof typeof scenes; className: string };
export default function Art({ name, className }: Props) {
  return (
    <div className={`${styles.box} ${className}`}>
      <Image src={scenes[name]} alt="" loading="eager" fetchPriority="low" />
    </div>
  );
}
