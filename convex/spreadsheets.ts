import { v } from "convex/values";
import { query, mutation, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("spreadsheets").order("desc").take(50);
  },
});

export const get = query({
  args: { id: v.id("spreadsheets") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

function normalizeCell(value: string | undefined): string {
  return value ?? "";
}

function getTableWidth(headers: string[], rows: string[][]): number {
  return rows.reduce((maxWidth, row) => Math.max(maxWidth, row.length), headers.length);
}

function normalizeRow(cells: string[], width?: number): string[] {
  const normalizedCells = cells.map((cell) => normalizeCell(cell));

  if (width === undefined) {
    return normalizedCells;
  }

  while (normalizedCells.length < width) {
    normalizedCells.push("");
  }

  return normalizedCells.slice(0, width);
}

function normalizeHeaders(headers: string[], width: number): string[] {
  const normalizedHeaders = headers.map((header, index) =>
    index === 0 ? normalizeCell(header).replace(/^\uFEFF/, "") : normalizeCell(header)
  );

  while (normalizedHeaders.length < width) {
    normalizedHeaders.push("");
  }

  return normalizedHeaders.slice(0, width);
}

function hasSyntheticLeadingIndexColumn(headers: string[], rows: string[][]): boolean {
  if (headers.length === 0) {
    return false;
  }

  const firstHeader = headers[0].trim().replace(/^\uFEFF/, "");
  if (firstHeader !== "" && !/^unnamed:?\s*0$/i.test(firstHeader)) {
    return false;
  }

  const sampleSize = Math.min(rows.length, 50);
  let numberedRows = 0;
  let alignedRows = 0;

  for (let rowIndex = 0; rowIndex < sampleSize; rowIndex += 1) {
    const firstCell = rows[rowIndex]?.[0]?.trim() ?? "";
    if (firstCell === "") {
      continue;
    }

    if (!/^\d+$/.test(firstCell)) {
      return false;
    }

    numberedRows += 1;

    const firstValue = Number(firstCell);
    if (firstValue === rowIndex || firstValue === rowIndex + 1) {
      alignedRows += 1;
    }
  }

  return numberedRows > 0 && alignedRows / numberedRows >= 0.9;
}

function normalizeImportedTable(headers: string[], rows: string[][]): {
  headers: string[];
  rows: string[][];
} {
  const normalizedHeaders = headers.map((header, index) =>
    index === 0 ? normalizeCell(header).replace(/^\uFEFF/, "") : normalizeCell(header)
  );
  let normalizedRows = rows.map((row) => normalizeRow(row));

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

  const shouldStripSyntheticIndex = hasSyntheticLeadingIndexColumn(
    normalizedHeaders,
    normalizedRows
  );

  const trimmedHeaders = shouldStripSyntheticIndex
    ? normalizedHeaders.slice(1)
    : normalizedHeaders;
  const trimmedRows = shouldStripSyntheticIndex
    ? normalizedRows.map((row) => row.slice(1))
    : normalizedRows;
  const tableWidth = getTableWidth(trimmedHeaders, trimmedRows);

  return {
    headers: normalizeHeaders(trimmedHeaders, tableWidth),
    rows: trimmedRows.map((row) => normalizeRow(row, tableWidth)),
  };
}

export const getRows = query({
  args: { spreadsheetId: v.id("spreadsheets") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("rows")
      .withIndex("by_spreadsheetId_and_rowIndex", (q) =>
        q.eq("spreadsheetId", args.spreadsheetId)
      )
      .order("asc")
      .take(10000);
  },
});

export const createSpreadsheet = mutation({
  args: {
    name: v.string(),
    headers: v.array(v.string()),
    rows: v.array(v.array(v.string())),
    fileId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const normalizedTable = normalizeImportedTable(args.headers, args.rows);

    const spreadsheetId = await ctx.db.insert("spreadsheets", {
      name: args.name,
      headers: normalizedTable.headers,
      fileId: args.fileId,
    });
    for (let i = 0; i < normalizedTable.rows.length; i++) {
      await ctx.db.insert("rows", {
        spreadsheetId,
        rowIndex: i,
        cells: normalizeRow(normalizedTable.rows[i], normalizedTable.headers.length),
      });
    }
    return spreadsheetId;
  },
});

export const updateCell = mutation({
  args: {
    rowId: v.id("rows"),
    colIndex: v.number(),
    value: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.rowId);
    if (!row) throw new Error("Row not found");
    const spreadsheet = await ctx.db.get(row.spreadsheetId);
    if (!spreadsheet) throw new Error("Spreadsheet not found");

    const newCells = normalizeRow(row.cells, spreadsheet.headers.length);
    newCells[args.colIndex] = args.value;

    await ctx.db.patch(args.rowId, { cells: newCells });
  },
});

export const addRow = mutation({
  args: {
    spreadsheetId: v.id("spreadsheets"),
    cells: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const spreadsheet = await ctx.db.get(args.spreadsheetId);
    if (!spreadsheet) throw new Error("Spreadsheet not found");

    const existing = await ctx.db
      .query("rows")
      .withIndex("by_spreadsheetId_and_rowIndex", (q) =>
        q.eq("spreadsheetId", args.spreadsheetId)
      )
      .order("desc")
      .take(1);
    const nextIndex = existing.length > 0 ? existing[0].rowIndex + 1 : 0;
    return await ctx.db.insert("rows", {
      spreadsheetId: args.spreadsheetId,
      rowIndex: nextIndex,
      cells: normalizeRow(args.cells, spreadsheet.headers.length),
    });
  },
});

export const deleteRow = mutation({
  args: { rowId: v.id("rows") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.rowId);
  },
});

export const deleteSpreadsheet = mutation({
  args: { id: v.id("spreadsheets") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("rows")
      .withIndex("by_spreadsheetId_and_rowIndex", (q) =>
        q.eq("spreadsheetId", args.id)
      )
      .take(500);
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
    if (rows.length === 500) {
      await ctx.scheduler.runAfter(0, internal.spreadsheets.deleteRemainingRows, {
        spreadsheetId: args.id,
      });
    }
    const spreadsheet = await ctx.db.get(args.id);
    if (spreadsheet?.fileId) {
      await ctx.storage.delete(spreadsheet.fileId);
    }
    await ctx.db.delete(args.id);
  },
});

export const deleteRemainingRows = internalMutation({
  args: { spreadsheetId: v.id("spreadsheets") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("rows")
      .withIndex("by_spreadsheetId_and_rowIndex", (q) =>
        q.eq("spreadsheetId", args.spreadsheetId)
      )
      .take(500);
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
    if (rows.length === 500) {
      await ctx.scheduler.runAfter(
        0,
        internal.spreadsheets.deleteRemainingRows,
        { spreadsheetId: args.spreadsheetId }
      );
    }
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const updateHeaders = mutation({
  args: {
    id: v.id("spreadsheets"),
    headers: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { headers: args.headers });
  },
});

export const getFileUrl = query({
  args: { fileId: v.id("_storage") },
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.fileId);
  },
});
