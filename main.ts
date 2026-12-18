// Fastest Nested JSON Flattener to Dotted CSV — make.fun entry.
//
// Reads a JSON array of objects from /input/<id>.in and writes a
// deterministic CSV table to /output/<id>.out. When no /input/*.in
// files exist, reads the array from stdin and writes the table to
// stdout instead (the public sample mode).
//
// Table rules (byte-for-byte):
//   - nested plain objects flatten into dotted column names (a.b.c);
//   - arrays stay whole as compact JSON strings;
//   - null and missing fields become empty cells;
//   - the header is every unique column name, sorted with
//     JavaScript's default string sort (UTF-16 code-unit order);
//   - input row order is preserved;
//   - a field is quoted exactly when it holds a comma, a double
//     quote, an LF or a CR, with inner quotes doubled (RFC 4180);
//   - every line ends with a single LF, the last one included.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";

// A field needs quotes exactly when it holds one of these four
// characters; everything else is written bare.
const NEEDS_QUOTE = /[",\n\r]/;

function quoteField(text) {
  return NEEDS_QUOTE.test(text)
    ? '"' + text.replaceAll('"', '""') + '"'
    : text;
}

// Flatten one parsed row into `out`, a Map from dotted column name
// to cell text, with an explicit stack instead of recursion: one
// pass, no function-call overhead per node, and no recursion-depth
// limit however deep the nesting goes. Plain objects are opened
// up; every other value is one cell. An empty object contributes
// no column at all.
function flattenInto(row, out) {
  const stack = [[row, ""]];
  while (stack.length > 0) {
    const [value, prefix] = stack.pop();
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      for (const key of Object.keys(value)) {
        stack.push([value[key], prefix === "" ? key : prefix + "." + key]);
      }
    } else if (value === null) {
      out.set(prefix, "");
    } else if (typeof value === "string") {
      out.set(prefix, value);
    } else if (Array.isArray(value)) {
      out.set(prefix, JSON.stringify(value));
    } else {
      // Number or boolean: JSON.stringify gives the exact scalar
      // text (1e+21, 1e-7, 0.000001, true, false, ...).
      out.set(prefix, JSON.stringify(value));
    }
  }
}

// Turn the parsed rows into the whole CSV text in one pass over
// the flattened rows, then a single join.
function toCsv(rows) {
  const columnSet = new Set();
  const flatRows = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const flat = new Map();
    flattenInto(rows[i], flat);
    flatRows[i] = flat;
    for (const name of flat.keys()) columnSet.add(name);
  }
  // Default sort with no comparator: UTF-16 code-unit order.
  const columns = [...columnSet].sort();
  const lines = new Array(rows.length + 1);
  lines[0] = columns.map(quoteField).join(",");
  for (let i = 0; i < rows.length; i++) {
    const flat = flatRows[i];
    const cells = new Array(columns.length);
    for (let c = 0; c < columns.length; c++) {
      const cell = flat.get(columns[c]);
      cells[c] = cell === undefined ? "" : quoteField(cell);
    }
    lines[i + 1] = cells.join(",");
  }
  return lines.join("\n") + "\n";
}

function main() {
  let inputFiles = [];
  try {
    inputFiles = readdirSync("/input")
      .filter((name) => name.endsWith(".in"))
      .sort();
  } catch {
    inputFiles = [];
  }
  if (inputFiles.length > 0) {
    mkdirSync("/output", { recursive: true });
    for (const name of inputFiles) {
      const rows = JSON.parse(readFileSync("/input/" + name, "utf8"));
      const outName = name.slice(0, -".in".length) + ".out";
      writeFileSync("/output/" + outName, toCsv(rows));
    }
    return;
  }
  // Sample mode: stdin -> stdout.
  const text = readFileSync(0, "utf8");
  if (text.trim() !== "") {
    process.stdout.write(toCsv(JSON.parse(text)));
  }
}

main();
