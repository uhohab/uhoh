import csv from "papaparse";

// A stranger may have written something that a spreadsheet would run, such as =1+1. A ' before it makes it text. It
// counts in the middle too: a spreadsheet may split the file at other signs than we do, and begin a new cell there.
// Japanese ones also run the wide signs. What doesn't show, \p{C}, may come before the sign, as some leave that out. It
// looks for the sign first, and then back from it: the other way around, a few thousand empty lines would take long.
const FORMULA = /(?=[=+\-@＝＋－＠])(?<=(?:^|[,;\t\r\n])[\s"\p{C}]*)/gu;
const asText = (words: string | null) => (words ?? "").replace(FORMULA, "'");

// A table as a file for spreadsheets and other systems. Each row has one text for each of the `columns`, and the
// `separator` stands between them.
export const toCsv = (columns: string[], rows: (string | null)[][], separator: string) =>
  csv.unparse(
    { fields: columns, data: rows.map((row) => row.map(asText)) },
    { delimiter: separator },
  );
