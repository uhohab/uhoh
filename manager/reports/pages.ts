import { inBatches } from "../../lib/batches.ts";

export type Page<Saved> = {
  organization: string;
  publicKey: string;
  revision: string | null;
  reports: Saved[];
  next?: string | null;
  deleted: number;
};

// The list can catch up on its next refresh. An export must describe a single revision across all pages.
export async function readReports<Saved, Opened>(
  { organization, publicKey }: { organization: string; publicKey: string },
  get: (path: string, options: { organization: string }) => Promise<Page<Saved>>,
  openReport: (report: Saved) => Opened | Promise<Opened>,
  { exporting }: { exporting?: boolean } = {},
) {
  const reports: Opened[] = [];
  let after: string | null | undefined;
  let revision: string | null | undefined;
  for (;;) {
    const page = await get(after ? `manager/reports?after=${after}` : "manager/reports", {
      organization,
    });
    if (page.organization !== organization || page.publicKey !== publicKey)
      throw Object.assign(new Error("The organization or key changed"), { status: 409 });
    if (exporting && after && page.revision !== revision) throw new Error("The reports changed");
    revision = page.revision;
    reports.push(...(await inBatches(page.reports, openReport)));
    if (!page.next) return { reports, deleted: page.deleted };
    after = page.next;
  }
}
