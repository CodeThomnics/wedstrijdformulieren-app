import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { useMutation } from "convex/react";
import { api } from "../convex/_generated/api";
import { parseCsv } from "./csv";

const MICROSERVICE_URL = "/convert";

export default function FileUpload({
  onUploaded = () => {},
}: {
  onUploaded?: () => void;
} = {}) {
  const generateUploadUrl = useMutation(api.spreadsheets.generateUploadUrl);
  const createSpreadsheet = useMutation(api.spreadsheets.createSpreadsheet);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      for (const file of acceptedFiles) {
        setUploading(true);
        setError(null);
        try {
          const lowerName = file.name.toLowerCase();
          let csvText: string;

          if (lowerName.endsWith(".csv")) {
            csvText = await file.text();
          } else if (lowerName.match(/\.xlsx?$|\.xls$/)) {
            const formData = new FormData();
            formData.append("file", file);
            const convertRes = await fetch(`${MICROSERVICE_URL}/excel-to-csv`, {
              method: "POST",
              body: formData,
            });
            if (!convertRes.ok) {
              throw new Error(
                `Conversion failed: ${convertRes.status} ${await convertRes.text()}`
              );
            }
            csvText = await convertRes.text();
          } else {
            throw new Error("Unsupported file type. Please upload .xlsx, .xls or .csv files.");
          }

          const { headers, rows } = await parseCsv(csvText);
          if (headers.length === 0) {
            throw new Error("The file appears to be empty");
          }

          const uploadUrl = await generateUploadUrl();
          const uploadRes = await fetch(uploadUrl, {
            method: "POST",
            body: file,
          });
          if (!uploadRes.ok) {
            throw new Error(`File upload failed: ${uploadRes.status} ${uploadRes.statusText}`);
          }

          const uploadResult = await uploadRes.json();
          const fileId = uploadResult?.storageId;
          if (!fileId) {
            throw new Error("Upload did not return a storageId");
          }

          await createSpreadsheet({
            name: file.name.replace(/\.(xlsx?|csv)$/i, ""),
            headers,
            rows,
            fileId,
          });

          onUploaded();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Upload failed");
        } finally {
          setUploading(false);
        }
      }
    },
    [generateUploadUrl, createSpreadsheet, onUploaded]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
      "application/vnd.ms-excel": [".xls"],
      "text/csv": [".csv"],
    },
    multiple: true,
  });

  return (
    <div className="mb-6 text-slate-700 dark:text-slate-100">
      <div
        {...getRootProps()}
        className={`border-2 rounded-xl p-8 text-center transition border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
          isDragActive
            ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-900 dark:text-blue-200"
            : uploading
            ? "border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-500 dark:bg-amber-900 dark:text-amber-100 cursor-wait"
            : "hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700 dark:hover:border-blue-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        }`}
      >
        <input {...getInputProps()} />
        {uploading ? (
          <p>Uploading and converting...</p>
        ) : isDragActive ? (
          <p>Drop the Excel file here...</p>
        ) : (
          <p>Drag &amp; drop Excel files here, or click to select</p>
        )}
      </div>
      {error && <p className="mt-2 text-red-600 text-sm dark:text-red-400">{error}</p>}
    </div>
  );
}
