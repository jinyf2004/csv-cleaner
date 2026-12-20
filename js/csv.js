/**
 * Pure CSV utilities: parse, profile, clean and serialize.
 * No dependencies — works in the browser and in Node (for tests).
 */

/** Detect the most likely delimiter on the first line (outside quotes). */
export function detectDelimiter(text) {
  const firstLine = (text || "").split(/\r?\n/)[0] || "";
  const candidates = [",", ";", "\t"];
  let best = ",";
  let bestCount = -1;
  for (const delim of candidates) {
    const count = countOutsideQuotes(firstLine, delim);
    if (count > bestCount) {
      best = delim;
      bestCount = count;
    }
  }
  return best;
}

function countOutsideQuotes(line, char) {
  let count = 0;
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === char && !inQuotes) count++;
  }
  return count;
}

/** Parse CSV text into { headers, rows }. Rows are padded to the header width. */
export function parseCSV(text) {
  const src = (text || "").replace(/^﻿/, "");
  const delim = detectDelimiter(src);
  const all = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      all.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    all.push(row);
  }

  if (all.length === 0) return { headers: [], rows: [] };
  const headers = all[0];
  const width = Math.max(headers.length, ...all.map((r) => r.length));
  const pad = (r) => {
    const copy = r.slice();
    while (copy.length < width) copy.push("");
    return copy;
  };
  const paddedHeaders = pad(headers).map((h, i) => h || `column_${i + 1}`);
  const rows = all.slice(1).map(pad);
  return { headers: paddedHeaders, rows };
}

/** Serialize headers + rows back to CSV text, quoting fields when needed. */
export function serializeCSV(headers, rows) {
  const escape = (value) => {
    const str = String(value ?? "");
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return [headers, ...rows].map((r) => r.map(escape).join(",")).join("\n") + "\n";
}

/** Normalize header names: trim, lowercase, spaces/punctuation -> underscores, dedupe. */
export function normalizeHeaders(headers) {
  const seen = new Map();
  return headers.map((header, i) => {
    let name = String(header)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9一-鿿]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!name) name = `column_${i + 1}`;
    const count = seen.get(name) || 0;
    seen.set(name, count + 1);
    return count === 0 ? name : `${name}_${count + 1}`;
  });
}

export function trimCells(rows) {
  return rows.map((row) => row.map((cell) => String(cell ?? "").trim()));
}

export function dropEmptyRows(rows) {
  return rows.filter((row) => row.some((cell) => String(cell).trim() !== ""));
}

export function dropDuplicateRows(rows) {
  const seen = new Set();
  const kept = [];
  for (const row of rows) {
    const key = JSON.stringify(row);
    if (!seen.has(key)) {
      seen.add(key);
      kept.push(row);
    }
  }
  return kept;
}

/** Remove columns that are empty in every row. Returns { headers, rows }. */
export function dropEmptyColumns(headers, rows) {
  const keep = headers
    .map((_, col) => col)
    .filter((col) => rows.some((row) => String(row[col] ?? "").trim() !== ""));
  if (keep.length === headers.length) return { headers, rows };
  return {
    headers: keep.map((col) => headers[col]),
    rows: rows.map((row) => keep.map((col) => row[col])),
  };
}

/** Apply the selected cleaning actions immutably and return { headers, rows, stats }. */
export function applyCleaning(headers, rows, options = {}) {
  const stats = {
    rowsBefore: rows.length,
    rowsAfter: rows.length,
    duplicatesRemoved: 0,
    emptyRowsRemoved: 0,
    emptyColumnsRemoved: 0,
    cellsTrimmed: 0,
  };
  let nextHeaders = headers.slice();
  let nextRows = rows.map((row) => row.slice());

  if (options.normalizeHeaders) nextHeaders = normalizeHeaders(nextHeaders);
  if (options.trim) {
    nextRows.forEach((row, r) => {
      row.forEach((cell, c) => {
        const trimmed = String(cell).trim();
        if (trimmed !== cell) stats.cellsTrimmed++;
        row[c] = trimmed;
      });
    });
  }
  if (options.dropEmptyRows) {
    const before = nextRows.length;
    nextRows = dropEmptyRows(nextRows);
    stats.emptyRowsRemoved = before - nextRows.length;
  }
  if (options.dropDuplicates) {
    const before = nextRows.length;
    nextRows = dropDuplicateRows(nextRows);
    stats.duplicatesRemoved = before - nextRows.length;
  }
  if (options.dropEmptyColumns) {
    const result = dropEmptyColumns(nextHeaders, nextRows);
    stats.emptyColumnsRemoved = nextHeaders.length - result.headers.length;
    nextHeaders = result.headers;
    nextRows = result.rows;
  }
  stats.rowsAfter = nextRows.length;
  return { headers: nextHeaders, rows: nextRows, stats };
}

/** Per-column profile: missing count, unique count, inferred type and numeric stats. */
export function columnProfile(headers, rows) {
  return headers.map((name, col) => {
    const values = rows.map((row) => String(row[col] ?? "").trim());
    const nonEmpty = values.filter((v) => v !== "");
    const missing = values.length - nonEmpty.length;
    const unique = new Set(nonEmpty).size;
    const isNumeric = nonEmpty.length > 0 && nonEmpty.every((v) => /^-?\d+(\.\d+)?$/.test(v));
    const profile = { name, missing, unique, type: nonEmpty.length === 0 ? "empty" : isNumeric ? "number" : "text" };
    if (isNumeric) {
      const nums = nonEmpty.map(Number);
      profile.min = Math.min(...nums);
      profile.max = Math.max(...nums);
      profile.avg = Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
    }
    return profile;
  });
}

/** Quick issue summary shown in the UI before cleaning. */
export function detectIssues(headers, rows) {
  const trimmed = trimCells(rows);
  const uniqueKeys = new Set(trimmed.map((row) => JSON.stringify(row)));
  const emptyColumns = dropEmptyColumns(headers, rows);
  const headersNeedNormalizing = headers.some((h, i) => normalizeHeaders(headers)[i] !== h);
  const cellWhitespace = trimmed.some((row, r) => row.some((cell, c) => cell !== rows[r][c]));
  const missingCells = trimmed.reduce(
    (sum, row) => sum + row.filter((cell) => cell === "").length, 0);
  return {
    duplicateRows: rows.length - uniqueKeys.size,
    emptyRows: rows.length - dropEmptyRows(rows).length,
    emptyColumns: headers.length - emptyColumns.headers.length,
    headersNeedNormalizing,
    cellWhitespace,
    missingCells,
  };
}
