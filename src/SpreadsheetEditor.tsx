import { useState, useRef, useEffect } from "react";
import { useConvex, useMutation, useQuery } from "convex/react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { api } from "../convex/_generated/api";
import type { Id, Doc } from "../convex/_generated/dataModel";
import { toCsv } from "./csv";

const MICROSERVICE_URL = "/convert";

function EditableCell({
  value,
  onSave,
}: {
  value: string;
  onSave: (val: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const startEditing = () => setEditing(true);

  const baseCellClass =
    "whitespace-nowrap border border-slate-200 px-2 py-1 text-sm text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";

  if (!editing) {
    return (
      <td
        tabIndex={0}
        onClick={startEditing}
        onFocus={startEditing}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            startEditing();
          }
        }}
        className={`${baseCellClass} focus:outline-none focus:ring-2 focus:ring-blue-500`}
      >
        {value || "\u00A0"}
      </td>
    );
  }

  const commit = () => {
    if (draft !== value) onSave(draft);
    setEditing(false);
  };

  return (
    <td className="border border-blue-300 bg-white p-0 dark:border-blue-500 dark:bg-slate-800">
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
      />
    </td>
  );
}

export default function SpreadsheetEditor() {
  const { spreadsheetId: rawId } = useParams({
    from: "/spreadsheets/$spreadsheetId",
  });
  const spreadsheetId = rawId as Id<"spreadsheets">;
  const navigate = useNavigate();
  const spreadsheet = useQuery(api.spreadsheets.get, { id: spreadsheetId });
  const rows = useQuery(api.spreadsheets.getRows, { spreadsheetId });
  const updateCell = useMutation(api.spreadsheets.updateCell);

  if (!spreadsheet || !rows) {
    return <div className="text-center text-slate-500 dark:text-slate-300 py-8">Loading spreadsheet...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <button
          onClick={() => navigate({ to: "/" })}
          className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          &larr; Back
        </button>
        <h2 className="flex-1 text-xl font-semibold text-slate-800 dark:text-slate-100">{spreadsheet.name}</h2>
        <div className="flex items-center gap-2">
          <DownloadButton spreadsheetId={spreadsheetId} />
        </div>
      </div>

      <div className="overflow-auto rounded-xl border border-slate-200 bg-white shadow-sm max-h-[70vh] dark:border-slate-700 dark:bg-slate-900">
        <table className="min-w-full border-collapse text-sm">
          <thead className="text-left text-xs uppercase tracking-wider bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <tr>
              <th className="sticky left-0 z-20 border border-slate-200 bg-slate-100 px-2 py-2 text-center text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">#</th>
              {spreadsheet.headers.map((header: string, i: number) => (
                <th key={i} className="border-slate-200 border px-2 py-2 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row: Doc<"rows">, rowIdx: number) => (
              <tr key={row._id} className="hover:bg-slate-50 even:bg-slate-50/50 dark:hover:bg-slate-800 dark:even:bg-slate-900">
                <td className="sticky left-0 z-10 border border-slate-200 bg-slate-100 px-2 py-1 text-center text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">{rowIdx + 1}</td>
                {spreadsheet.headers.map((_, colIdx: number) => (
                  <EditableCell
                    key={`${row._id}-${colIdx}`}
                    value={row.cells[colIdx] || ""}
                    onSave={(val) =>
                      updateCell({
                        rowId: row._id,
                        colIndex: colIdx,
                        value: val,
                      })
                    }
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length === 0 && (
        <p className="text-center text-slate-500 dark:text-slate-300 py-8">No rows yet.</p>
      )}
    </div>
  );
}

function DownloadButton({
  spreadsheetId,
}: {
  spreadsheetId: Id<"spreadsheets">;
}) {
  const convex = useConvex();
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      // Export from a fresh Convex snapshot so conversion always matches backend state.
      const [freshSpreadsheet, freshRows] = await Promise.all([
        convex.query(api.spreadsheets.get, { id: spreadsheetId }),
        convex.query(api.spreadsheets.getRows, { spreadsheetId }),
      ]);

      if (!freshSpreadsheet) {
        throw new Error("Spreadsheet not found");
      }

      const rawRows = freshRows.map((row: Doc<"rows">) => row.cells);
      const csvText = await toCsv(freshSpreadsheet.headers, rawRows);
      console.log("CSV payload to send to converter:\n", csvText);
      // Convert CSV to Excel via microservice – prefix with UTF-8 BOM so the
      // converter reliably detects encoding and no characters are lost.
      const csvBlob = new Blob(["\uFEFF" + csvText], { type: "text/csv" });
      const formData = new FormData();
      formData.append("file", csvBlob, `${freshSpreadsheet.name}.csv`);
      const response = await fetch(`${MICROSERVICE_URL}/csv-to-excel`, {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        throw new Error(`Conversion failed: ${response.status}`);
      }
      const blob = await response.blob();
      console.log("Received converted Excel blob", {
        blob,
        type: blob.type,
        size: blob.size,
      });

      // Trigger download
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${freshSpreadsheet.name}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Download failed:", error);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button
      onClick={handleDownload}
      disabled={downloading}
      className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
    >
      {downloading ? "Exporting..." : "Export Excel"}
    </button>
  );
}
