"use client";

import { useTranslations } from "next-intl";
import Button from "@/components/Button";
import Title from "@/components/Title";
import styles from "./standalone.module.css";

// Shows instead of a page if our code breaks there. Next.js would otherwise show a page of its own, only in English.
// Loading the page again also helps when a part of the code never arrived, and keeps the key after the # in the address.
export default function Crash() {
  const t = useTranslations("Crash");

  return (
    <main className={styles.crash}>
      <div role="alert">
        <Title as="h1" of="Crash" />
        <p>{t("text")}</p>
      </div>
      <Button label={t("button")} onClick={() => location.reload()} />
    </main>
  );
}
