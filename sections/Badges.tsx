import { useTranslations } from "next-intl";
import Image from "next/image";
import box from "@/public/badges/box.svg";
import lock from "@/public/badges/lock.svg";
import shield from "@/public/badges/shield.svg";
import worker from "@/public/badges/worker.svg";
import styles from "./Badges.module.css";

const drawings = { worker, lock, box, shield };

// What makes it safe to report, right under the hero. The drawings only illustrate the words beside
// them, so they have no alt text.
export default function Badges() {
  const t = useTranslations("Badges");

  return (
    <ul className={`wrap ${styles.badges}`}>
      {Object.entries(drawings).map(([name, drawing]) => (
        <li key={name}>
          <Image src={drawing} alt="" loading="eager" />
          {t(name as keyof typeof drawings)}
        </li>
      ))}
    </ul>
  );
}
