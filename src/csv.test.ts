import { test, expect } from "vitest";
import { parseCsv, toCsv } from "./csv";

test("shifts rows right when missing leading empty column to match headers", async () => {
  const content = ",A,B\n1,2\n3,4";
  const result = await parseCsv(content);
  // Before fix: rows were [["1", "2", ""], ["3", "4", ""]]
  // After fix: rows are [["", "1", "2"], ["", "3", "4"]]
  expect(result.headers).toEqual(["", "A", "B"]);
  expect(result.rows[0]).toEqual(["", "1", "2"]);
  expect(result.rows[1]).toEqual(["", "3", "4"]);
});

test("shifts right when length matches but has trailing commas/empty cells (like Excel to CSV pads)", async () => {
  const content = "Unnamed: 0,A,B\n1,2,\n3,4,";
  const result = await parseCsv(content);
  expect(result.headers).toEqual(["Unnamed: 0", "A", "B"]);
  expect(result.rows[0]).toEqual(["", "1", "2"]);
  expect(result.rows[1]).toEqual(["", "3", "4"]);
});

test("handles purely empty first column correctly", async () => {
  const content = ",A,B\n,1,2\n,3,4";
  const result = await parseCsv(content);
  expect(result.headers).toEqual(["", "A", "B"]);
  expect(result.rows[0]).toEqual(["", "1", "2"]);
});

test("does not shift if lengths match and right column actually has data", async () => {
  const content = "Unnamed: 0,A,B\n1,2,3";
  const result = await parseCsv(content);
  expect(result.headers).toEqual(["Unnamed: 0", "A", "B"]);
  expect(result.rows[0]).toEqual(["1", "2", "3"]);
});

test("does not shift if first column is totally empty for all rows (no data shifted into first column)", async () => {
  const content = "Unnamed: 0,A,B\n,2,\n,4,";
  const result = await parseCsv(content);
  expect(result.headers).toEqual(["Unnamed: 0", "A", "B"]);
  expect(result.rows[0]).toEqual(["", "2", ""]);
});

test("converts table to CSV text for final csv-to-excel path", async () => {
  const headers = ["Name", "Age"];
  const rows = [["Alice", "30"], ["Bob", "25"]];

  const csvText = await toCsv(headers, rows);

  expect(csvText).toBe("Name,Age\r\nAlice,30\r\nBob,25\r\n");
});
