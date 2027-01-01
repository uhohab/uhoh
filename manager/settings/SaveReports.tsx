import { useFormatter, useTranslations } from "next-intl";
import { useRef } from "react";
import Button from "@/components/Button";
import { today } from "@/lib/day";
import { useWork } from "@/lib/useWork";
import { type Opened, statusLabel } from "@/manager/reports/changes";
import type { Line } from "@/manager/reports/data";
import type { Server } from "./server";

// Saves all reports in a file for Excel and other systems (CSV). It is made here, as nobody but the managers can open
// the reports. The terms promise what is in it, under "Terms.data" in messages/.
type Props = { server: Server; organization: string };
export default function SaveReports({ server, organization }: Props) {
  const t = useTranslations("Settings.file");
  const manager = useTranslations("Manager");
  const nameOf = useTranslations("Risk");
  const format = useFormatter();
  const [status, run] = useWork();
  const button = useRef<HTMLButtonElement>(null);

  const columns: Record<string, (report: Opened) => string | null> = {
    [manager("columns.date")]: ({ date }) => date,
    [manager("columns.danger")]: ({ danger }) => danger,
    [manager("columns.place")]: ({ place }) => place,
    [manager("columns.risk")]: ({ risk }) => nameOf(risk ?? "unknown"),
    [manager("details.status")]: ({ fixed }) => manager(statusLabel(fixed)),
    [manager("columns.comments")]: ({ comments }) => comments.map(lineOf).join("\n"),
    [manager("note.title")]: ({ shared }) => (shared ? lineOf(shared) : ""),
  };

  const save = async () => {
    const { toCsv } = await import("./csv"); // not until someone needs it
    const { reports } = await server.readReports({ exporting: true });
    if (!button.current) return; // the manager left Settings or logged out during the read
    const newestFirst = reports.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
    const readers = Object.values(columns);
    const rows = newestFirst.map((report) => readers.map((read) => read(report)));
    // Excel wants a semicolon where people write 1,5 and a comma where they write 1.5.
    const separator = format.number(1.5).includes(",") ? ";" : ",";
    download(`uhoh-${organization}-${today()}.csv`, toCsv(Object.keys(columns), rows, separator));
  };

  return (
    <section>
      <h2>{t("title")}</h2>
      <p>{t("text")}</p>
      {status === "failed" && <p role="alert">{t("failed")}</p>}
      <Button
        ref={button}
        label={t("button")}
        variant="line"
        disabled={status === "busy"}
        onClick={() => run(save)}
      />
    </section>
  );
}

const lineOf = ({ date, text }: Line) => `${date}: ${text}`;

function download(name: string, text: string) {
  const start = "\uFEFF"; // tells Excel that å, ä and ö are written the usual way (UTF-8)
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([start, text], { type: "text/csv" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000); // when the browser has surely read it
}
