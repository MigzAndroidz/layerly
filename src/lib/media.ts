import {
  FILE_TYPES,
  MAX_FILE_BYTES,
  MAX_FILE_NAME,
  type BottleFile,
  type FileType,
} from "./schemas";

const extensionTypes: Record<string, FileType> = {
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  json: "application/json",
  md: "text/plain",
};

export function safeFileName(name: string) {
  const base = name.replace(/\\/g, "/").split("/").pop() ?? "";
  return base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_FILE_NAME);
}

export function resolveFileType(file: Pick<File, "name" | "type">): FileType | undefined {
  if (FILE_TYPES.includes(file.type as FileType)) return file.type as FileType;
  const extension = safeFileName(file.name).split(".").pop()?.toLowerCase() ?? "";
  if (!file.type || file.type === "application/octet-stream") return extensionTypes[extension];
  return undefined;
}

export function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export async function readAttachment(file: File): Promise<BottleFile> {
  const name = safeFileName(file.name);
  if (!name) throw new Error("Choose a file with a name.");
  if (!file.size) throw new Error("That file is empty.");
  if (file.size > MAX_FILE_BYTES) throw new Error("Each file must be 2 MB or smaller.");
  const type = resolveFileType(file);
  if (!type) throw new Error("Use a PDF, text, CSV or JSON file.");
  return { id: crypto.randomUUID(), name, type, blob: file.slice(0, file.size, type) };
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
