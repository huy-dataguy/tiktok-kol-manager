/**
 * Minimal CSV reader for bulk KOL import.
 *
 * Handles the shapes the research exports actually use: UTF-8 BOM, CRLF,
 * quoted fields with commas, escaped quotes and newlines inside a quoted
 * field. It intentionally does not try to guess delimiters or types.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

export interface CsvTable {
  header: string[];
  rows: Array<{ line: number; cells: string[] }>;
}

/** Parse a CSV with a header row into named columns. */
export function parseCsvTable(text: string): CsvTable {
  const raw = parseCsv(text);
  if (raw.length === 0) return { header: [], rows: [] };

  const header = raw[0].map((cell) => cell.replace(/^\uFEFF/, '').trim().toLowerCase());
  const rows = raw.slice(1).map((cells, index) => ({ line: index + 2, cells }));
  return { header, rows };
}

export type CsvValue = string | number | boolean | null | undefined;

function escapeCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Serialize a header plus rows for the CSV export endpoints. */
export function toCsv(header: string[], rows: CsvValue[][]): string {
  const lines = [header, ...rows].map((cells) => cells.map(escapeCell).join(','));
  return `${lines.join('\n')}\n`;
}

export function columnIndex(header: string[], names: string[]): number {
  for (const name of names) {
    const index = header.indexOf(name);
    if (index !== -1) return index;
  }
  return -1;
}

export function cell(cells: string[], index: number): string {
  if (index < 0 || index >= cells.length) return '';
  return cells[index].trim();
}
