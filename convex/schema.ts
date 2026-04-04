import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  spreadsheets: defineTable({
    name: v.string(),
    headers: v.array(v.string()),
    fileId: v.optional(v.id("_storage")),
  }).index("by_name", ["name"]),

  rows: defineTable({
    spreadsheetId: v.id("spreadsheets"),
    rowIndex: v.number(),
    cells: v.array(v.string()),
  }).index("by_spreadsheetId_and_rowIndex", ["spreadsheetId", "rowIndex"]),
});
