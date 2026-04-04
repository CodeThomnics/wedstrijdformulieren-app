import { useQuery, useMutation } from "convex/react";
import { useNavigate } from "@tanstack/react-router";
import { api } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";

export default function SpreadsheetList() {
  const navigate = useNavigate();
  const spreadsheets = useQuery(api.spreadsheets.list);
  const deleteSpreadsheet = useMutation(api.spreadsheets.deleteSpreadsheet);

  if (!spreadsheets) {
    return <div className="text-center text-slate-500 dark:text-slate-300 py-8">Loading...</div>;
  }

  if (spreadsheets.length === 0) {
    return (
      <p className="text-center text-slate-500 dark:text-slate-300 py-10">
        No spreadsheets yet. Upload an Excel file to get started.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {spreadsheets.map((s: Doc<"spreadsheets">) => (
        <div
          key={s._id}
          className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-slate-700 dark:bg-slate-900"
        >
          <div
            className="flex-1 cursor-pointer"
            onClick={() =>
              navigate({
                to: "/spreadsheets/$spreadsheetId",
                params: { spreadsheetId: s._id },
              })
            }
          >
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">{s.name}</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">{s.headers.length} columns</p>
          </div>
          <button
            className="ml-4 rounded-md border border-red-200 px-3 py-1 text-sm font-medium text-red-600 transition hover:bg-red-50"
            onClick={(e) => {
              e.stopPropagation();
              if (confirm(`Delete "${s.name}"?`)) {
                deleteSpreadsheet({ id: s._id });
              }
            }}
          >
            Delete
          </button>
        </div>
      ))}
    </div>
  );
}
