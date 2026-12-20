import test from "node:test";
import assert from "node:assert/strict";

import {
  applyCleaning, columnProfile, detectDelimiter, detectIssues,
  dropEmptyColumns, dropEmptyRows, dropDuplicateRows,
  normalizeHeaders, parseCSV, serializeCSV, trimCells,
} from "../js/csv.js";

test("parseCSV handles simple rows", () => {
  const { headers, rows } = parseCSV("name,age\nAlice,30\nBob,25\n");
  assert.deepEqual(headers, ["name", "age"]);
  assert.deepEqual(rows, [["Alice", "30"], ["Bob", "25"]]);
});

test("parseCSV handles quoted fields, escaped quotes and newlines", () => {
  const { rows } = parseCSV('id,note\n1,"hello, world"\n2,"say ""hi"""\n3,"line1\nline2"\n');
  assert.equal(rows[0][1], "hello, world");
  assert.equal(rows[1][1], 'say "hi"');
  assert.equal(rows[2][1], "line1\nline2");
});

test("parseCSV handles CRLF and BOM", () => {
  const { headers, rows } = parseCSV("﻿a,b\r\n1,2\r\n");
  assert.deepEqual(headers, ["a", "b"]);
  assert.deepEqual(rows, [["1", "2"]]);
});

test("parseCSV pads short rows and names empty headers", () => {
  const { headers, rows } = parseCSV("a,,c\n1,2\n");
  assert.deepEqual(headers, ["a", "column_2", "c"]);
  assert.deepEqual(rows, [["1", "2", ""]]);
});

test("detectDelimiter picks semicolon and tab", () => {
  assert.equal(detectDelimiter("a;b;c\n1;2;3"), ";");
  assert.equal(detectDelimiter("a\tb\tc\n1\t2\t3"), "\t");
  assert.equal(detectDelimiter("a,b\n1,2"), ",");
});

test("serializeCSV quotes fields when needed and round-trips", () => {
  const headers = ["name", "note"];
  const rows = [["Alice", 'hello, "world"'], ["Bob", "plain"]];
  const text = serializeCSV(headers, rows);
  assert.match(text, /"hello, ""world"""/);
  const parsed = parseCSV(text);
  assert.deepEqual(parsed.headers, headers);
  assert.deepEqual(parsed.rows, rows);
});

test("normalizeHeaders trims, lowercases, converts punctuation and dedupes", () => {
  assert.deepEqual(
    normalizeHeaders([" Order ID ", "Amount (USD)", "Amount (USD)", "", "Region"]),
    ["order_id", "amount_usd", "amount_usd_2", "column_4", "region"],
  );
});

test("trimCells does not mutate the input", () => {
  const original = [[" a ", "b"]];
  const trimmed = trimCells(original);
  assert.deepEqual(trimmed, [["a", "b"]]);
  assert.deepEqual(original, [[" a ", "b"]]);
});

test("dropEmptyRows and dropDuplicateRows", () => {
  assert.deepEqual(dropEmptyRows([["a"], [""], ["  "], ["b"]]), [["a"], ["b"]]);
  assert.deepEqual(dropDuplicateRows([["a", "1"], ["b", "2"], ["a", "1"]]), [["a", "1"], ["b", "2"]]);
});

test("dropEmptyColumns removes columns empty in every row", () => {
  const result = dropEmptyColumns(["a", "b", "c"], [["1", "", "x"], ["2", "", "y"]]);
  assert.deepEqual(result.headers, ["a", "c"]);
  assert.deepEqual(result.rows, [["1", "x"], ["2", "y"]]);
});

test("applyCleaning runs the full pipeline and reports stats", () => {
  const headers = [" Name ", "Note", "Empty"];
  const rows = [
    [" Alice ", "hi", ""],
    ["", "", ""],
    ["Alice", "hi", ""],
    ["Bob", "  yo ", ""],
  ];
  const result = applyCleaning(headers, rows, {
    normalizeHeaders: true, trim: true, dropEmptyRows: true,
    dropDuplicates: true, dropEmptyColumns: true,
  });
  assert.deepEqual(result.headers, ["name", "note"]);
  assert.deepEqual(result.rows, [["Alice", "hi"], ["Bob", "yo"]]);
  assert.equal(result.stats.rowsBefore, 4);
  assert.equal(result.stats.rowsAfter, 2);
  assert.equal(result.stats.emptyRowsRemoved, 1);
  assert.equal(result.stats.duplicatesRemoved, 1);
  assert.equal(result.stats.emptyColumnsRemoved, 1);
  assert.ok(result.stats.cellsTrimmed >= 2);
});

test("columnProfile detects numeric stats and text columns", () => {
  const profiles = columnProfile(["name", "amount", "blank"], [
    ["a", "10", ""], ["b", "20.5", ""], ["c", "", ""],
  ]);
  assert.equal(profiles[0].type, "text");
  assert.equal(profiles[0].unique, 3);
  assert.equal(profiles[1].type, "number");
  assert.equal(profiles[1].missing, 1);
  assert.equal(profiles[1].min, 10);
  assert.equal(profiles[1].max, 20.5);
  assert.equal(profiles[1].avg, 15.25);
  assert.equal(profiles[2].type, "empty");
});

test("detectIssues counts problems in messy data", () => {
  const headers = [" Order Id ", "Region", "Empty"];
  const rows = [
    ["1", " North ", ""],
    [""], ["1", " North ", ""].map((v) => v),
  ];
  const issues = detectIssues(headers, rows);
  assert.equal(issues.duplicateRows, 1);
  assert.equal(issues.emptyColumns, 1);
  assert.equal(issues.headersNeedNormalizing, true);
  assert.equal(issues.cellWhitespace, true);
});

test("sample sales.csv parses and cleans to expected shape", async () => {
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(new URL("../sample/sales.csv", import.meta.url), "utf-8");
  const { headers, rows } = parseCSV(text);
  const result = applyCleaning(headers, rows, {
    normalizeHeaders: true, trim: true, dropEmptyRows: true,
    dropDuplicates: true, dropEmptyColumns: true,
  });
  assert.equal(result.headers.length, 5);
  assert.equal(result.headers[2], "amount_usd");
  assert.equal(result.stats.duplicatesRemoved, 2);
  assert.equal(result.stats.emptyColumnsRemoved, 1);
  assert.equal(result.stats.rowsAfter, 11);
});
