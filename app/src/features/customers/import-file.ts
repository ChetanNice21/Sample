import { IMPORT_FILE_MAX_ROWS, parseCsv } from "@doordelee/shared";
import i18n from "@/i18n";

export const IMPORT_FILE_MAX_BYTES = 3 * 1024 * 1024;

/** Reads a CSV or Excel file into rows of text (first sheet). SheetJS loads only when an Excel file is chosen. */
export async function readTable(file: File): Promise<string[][]> {
  if (file.size > IMPORT_FILE_MAX_BYTES) throw new Error(i18n.t("customers:fileTooBig"));
  const isExcel = /\.(xlsx|xls|xlsm)$/i.test(file.name);
  let rows: string[][];
  if (isExcel) {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
    const ws = wb.Sheets[wb.SheetNames[0]!];
    if (!ws) throw new Error(i18n.t("customers:noSheet"));
    rows = (XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "", blankrows: false }) as unknown[][]).map((r) => r.map((c) => String(c ?? "")));
    rows = rows.filter((r) => r.some((c) => c.trim() !== ""));
  } else if (/\.(csv|txt|tsv)$/i.test(file.name) || file.type.startsWith("text/")) {
    rows = parseCsv(new TextDecoder("utf-8").decode(await file.arrayBuffer()));
  } else throw new Error(i18n.t("customers:chooseCsv"));
  if (rows.length < 2) throw new Error(i18n.t("customers:needRows"));
  if (rows.length - 1 > IMPORT_FILE_MAX_ROWS) throw new Error(i18n.t("customers:tooManyRows", { max: IMPORT_FILE_MAX_ROWS }));
  return rows;
}
