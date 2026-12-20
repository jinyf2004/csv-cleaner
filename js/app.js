import {
  applyCleaning, columnProfile, detectIssues, parseCSV, serializeCSV,
} from "./csv.js";

const SAMPLE_CSV = ` Order ID ,Customer Name,Amount (USD), Region ,Notes,
1001,Alice Chen,120.50,North,Paid,
1002,  Bob Smith ,89.99,South,,
1003,Carol Wu,54.00 ,North,Priority,
1004,Dan Lee,210.75,East,Paid,
1002,Bob Smith,89.99,South,,
1005,Eve Park,,West,Pending approval,
1006,Frank Zhao,45.25,North,Paid,
1007,Grace Lin,300.00,South,Refund requested,
1008,Henry Tan,72.10,East,Paid,
1009,Ivy Gao,18.99,West,,
1010,Jack Ma,150.00,North,Paid,
1007,Grace Lin,300.00,South,Refund requested,
1011,Kate Hu,95.40 ,East,Paid,
`;

const PREVIEW_LIMIT = 100;
const state = { headers: [], rows: [], fileName: "", cleaned: null };

const $ = (id) => document.getElementById(id);

/* ---------- Loading ---------- */

function loadCSV(text, fileName) {
  const parsed = parseCSV(text);
  if (!parsed.headers.length) {
    showError("The file appears to be empty.");
    return;
  }
  state.headers = parsed.headers;
  state.rows = parsed.rows;
  state.fileName = fileName;
  $("error").hidden = true;
  $("results").hidden = false;
  $("file-name").textContent = `— ${fileName}`;
  refresh();
}

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = false;
}

function handleFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => loadCSV(String(reader.result), file.name);
  reader.onerror = () => showError("Could not read this file.");
  reader.readAsText(file);
}

/* ---------- Rendering ---------- */

function getOptions() {
  const options = {};
  document.querySelectorAll("[data-action]").forEach((box) => {
    options[box.dataset.action] = box.checked;
  });
  return options;
}

function refresh() {
  const issues = detectIssues(state.headers, state.rows);
  renderIssues(issues);
  const result = applyCleaning(state.headers, state.rows, getOptions());
  state.cleaned = result;
  renderStats(result.stats);
  renderProfile(columnProfile(result.headers, result.rows));
  renderPreview(result.headers, result.rows);
}

function makeChip(text, cls) {
  const span = document.createElement("span");
  span.className = `chip ${cls || ""}`.trim();
  span.textContent = text;
  return span;
}

function renderIssues(issues) {
  const container = $("issues");
  container.innerHTML = "";
  const chips = [];
  if (issues.duplicateRows) chips.push(makeChip(`${issues.duplicateRows} duplicate row(s)`, "warn"));
  if (issues.emptyRows) chips.push(makeChip(`${issues.emptyRows} empty row(s)`, "warn"));
  if (issues.emptyColumns) chips.push(makeChip(`${issues.emptyColumns} empty column(s)`, "warn"));
  if (issues.cellWhitespace) chips.push(makeChip("extra whitespace in cells", "warn"));
  if (issues.headersNeedNormalizing) chips.push(makeChip("headers need normalizing", "warn"));
  if (issues.missingCells) chips.push(makeChip(`${issues.missingCells} missing cell(s)`));
  if (chips.length === 0) chips.push(makeChip("No issues found", "good"));
  chips.forEach((chip) => container.appendChild(chip));
}

function renderStats(stats) {
  const container = $("stats");
  container.innerHTML = "";
  const items = [
    ["Rows", `${stats.rowsBefore} → ${stats.rowsAfter}`],
    ["Duplicates removed", stats.duplicatesRemoved],
    ["Empty rows removed", stats.emptyRowsRemoved],
    ["Empty columns removed", stats.emptyColumnsRemoved],
    ["Cells trimmed", stats.cellsTrimmed],
  ];
  items.forEach(([label, value]) => {
    const div = document.createElement("div");
    div.className = "stat";
    div.append(`${label}: `);
    const b = document.createElement("b");
    b.textContent = String(value);
    div.appendChild(b);
    container.appendChild(div);
  });
}

function renderProfile(profiles) {
  const body = document.querySelector("#profile tbody");
  body.innerHTML = "";
  profiles.forEach((p) => {
    const tr = document.createElement("tr");
    const cells = [
      p.name, p.type, p.missing, p.unique,
      p.min ?? "–", p.max ?? "–", p.avg ?? "–",
    ];
    cells.forEach((value, i) => {
      const td = document.createElement("td");
      if (i >= 2 && typeof value === "number") td.className = "num";
      td.textContent = String(value);
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}

function renderPreview(headers, rows) {
  const thead = document.querySelector("#preview thead");
  const tbody = document.querySelector("#preview tbody");
  thead.innerHTML = "";
  tbody.innerHTML = "";

  const headRow = document.createElement("tr");
  headers.forEach((h) => {
    const th = document.createElement("th");
    th.textContent = h;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);

  rows.slice(0, PREVIEW_LIMIT).forEach((row) => {
    const tr = document.createElement("tr");
    row.forEach((cell) => {
      const td = document.createElement("td");
      td.textContent = cell;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  $("preview-note").textContent = rows.length > PREVIEW_LIMIT
    ? `Showing the first ${PREVIEW_LIMIT} of ${rows.length} rows.`
    : `${rows.length} row(s) in the cleaned preview.`;
}

/* ---------- Download ---------- */

function downloadCleaned() {
  if (!state.cleaned) return;
  const csv = serializeCSV(state.cleaned.headers, state.cleaned.rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const base = state.fileName.replace(/\.[^.]+$/, "") || "data";
  link.href = url;
  link.download = `${base}-cleaned.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/* ---------- Events ---------- */

const dropzone = $("dropzone");
dropzone.addEventListener("click", () => $("file-input").click());
dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzone.classList.add("dragover");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzone.classList.remove("dragover");
  handleFile(event.dataTransfer.files[0]);
});
$("file-input").addEventListener("change", (event) => handleFile(event.target.files[0]));
$("sample-btn").addEventListener("click", () => loadCSV(SAMPLE_CSV, "sales.csv"));
document.querySelectorAll("[data-action]").forEach((box) =>
  box.addEventListener("change", refresh));
$("download-btn").addEventListener("click", downloadCleaned);

// ?sample=1 opens the page with the sample dataset preloaded (used in demos and screenshots).
if (new URLSearchParams(location.search).has("sample")) {
  loadCSV(SAMPLE_CSV, "sales.csv");
}
