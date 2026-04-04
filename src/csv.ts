import { parse } from "@std/csv/parse";
import { stringify } from "@std/csv/stringify";

function normalizeCell(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function getTableWidth(headers: string[], rows: string[][]): number {
  return rows.reduce((maxWidth, row) => Math.max(maxWidth, row.length), headers.length);
}

function normalizeRow(row: string[], width: number): string[] {
  const normalizedRow = row.map((cell) => normalizeCell(cell));
  while (normalizedRow.length < width) {
    normalizedRow.push("");
  }
  return normalizedRow.slice(0, width);
}

export async function parseCsv(content: string): Promise<{ headers: string[]; rows: string[][] }> {
  const parsedData = parse(content, {
    trimLeadingSpace: false,
    lazyQuotes: true,
    fieldsPerRecord: -1,
  });

  const rows = (parsedData || []).filter((row) =>
    row.some((cell) => String(cell).trim() !== "")
  );

  if (rows.length === 0) {
    return { headers: [], rows: [] };
  }

  const [headers = [], ...dataRows] = rows;
  return normalizeCsvTable(
    headers.map((cell) => normalizeCell(cell)),
    dataRows.map((row) => row.map((cell) => normalizeCell(cell)))
  );
}

export function normalizeCsvTable(headers: string[], rows: string[][]): { headers: string[]; rows: string[][] } {
  const normalizedHeaders = (headers || []).map((header) => normalizeCell(header));
  if (normalizedHeaders.length > 0) {
    normalizedHeaders[0] = normalizedHeaders[0].replace(/^\uFEFF/, "");
  }

  let normalizedRows = (rows || []).map((row) => row.map((cell) => normalizeCell(cell)));

  const firstHeaderEmpty =
    normalizedHeaders.length > 1 &&
    (normalizedHeaders[0] === "" || /^unnamed:?\s*0$/i.test(normalizedHeaders[0]));

  if (firstHeaderEmpty && normalizedRows.length > 0) {
    const allRowsShiftedOrShort = normalizedRows.every((row) => {
      if (row.length < normalizedHeaders.length) return true;
      return row.slice(normalizedHeaders.length - 1).every((cell) => cell === "");
    });
    const hasDataInFirstColumn = normalizedRows.some((row) => row[0]?.trim() !== "");

    if (allRowsShiftedOrShort && hasDataInFirstColumn) {
      normalizedRows = normalizedRows.map((row) => {
        const newRow = ["", ...row];
        if (newRow.length > normalizedHeaders.length && newRow[newRow.length - 1] === "") {
          newRow.pop();
        }
        return newRow;
      });
    }
  }

  const tableWidth = getTableWidth(normalizedHeaders, normalizedRows);

  while (normalizedHeaders.length < tableWidth) {
    normalizedHeaders.push("");
  }

  return {
    headers: normalizedHeaders,
    rows: normalizedRows.map((row) => normalizeRow(row, tableWidth)),
  };
}

export async function toCsv(headers: string[], rows: string[][]): Promise<string> {
  const width = headers.length;
  const paddedRows = rows.map((row) => {
    const r = row.map((cell) => normalizeCell(cell));
    while (r.length < width) r.push("");
    return r.slice(0, width);
  });
  return stringify([headers, ...paddedRows]);
}