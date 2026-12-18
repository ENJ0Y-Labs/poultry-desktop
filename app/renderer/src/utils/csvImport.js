const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_DATA_ROWS = 5000;
const MAX_CELL_CHARS = 10_000;

export const CSV_TEMPLATES = {
  batches: {
    label: "Batches / Flocks",
    version: "1.0",
    headers: ["type", "placement_date", "house_code", "initial_bird_count", "population_count_status", "supplier_name", "purchase_cost_recorded", "purchase_cost_naira"],
    required: ["type", "placement_date", "house_code", "initial_bird_count", "purchase_cost_recorded"],
    example: ["BROILER", "2026-01-15", "H-001", "1000", "ESTIMATED", "Example Chick Supplier", "true", "250000.00"],
  },
  houses: {
    label: "Houses / Pens",
    version: "1.0",
    headers: ["name", "code", "notes"],
    required: ["name", "code"],
    example: ["Brooder House", "H-001", "Replace or remove this example row"],
  },
  health: {
    label: "Health / Treatment Records", version: "1.0",
    headers: ["batch_code", "record_date", "condition_problem", "description", "action"],
    required: ["batch_code", "record_date", "condition_problem", "description", "action"],
    example: ["B-2026-001", "2026-01-15", "Respiratory signs", "Several birds showed coughing", "Isolated affected birds and contacted the farm adviser"],
  },
  drugs: {
    label: "Drug Records", version: "1.0",
    headers: ["batch_code", "record_date", "drug", "quantity", "cost_minor", "reason"],
    required: ["batch_code", "record_date", "drug", "quantity", "cost_minor", "reason"],
    example: ["B-2026-001", "2026-01-16", "Example drug name", "1", "250000", "Treatment for respiratory signs"],
  },
  vaccinations: {
    label: "Vaccination Records", version: "1.0",
    headers: ["batch_code", "record_date", "vaccine", "dose", "quantity", "notes"],
    required: ["batch_code", "record_date", "vaccine", "dose", "quantity"],
    example: ["B-2026-001", "2026-01-17", "Example vaccine name", "1 ml per bird", "100", "Replace or remove this example row"],
  },
  "feed-purchases": {
    label: "Historical Feed Purchases", version: "1.0",
    headers: ["feed_type_name", "feed_type_brand", "supplier_name", "purchase_date", "quantity", "unit", "total_cost_naira"],
    required: ["feed_type_name", "purchase_date", "quantity", "unit", "total_cost_naira"],
    example: ["Broiler Starter", "Example Brand", "Example Feed Supplier", "2026-01-02", "10", "bag", "125000.00"],
  },
  "feed-usage": {
    label: "Historical Feed Usage", version: "1.0",
    headers: ["feed_type_name", "feed_type_brand", "batch_code", "usage_date", "quantity", "unit", "reason"],
    required: ["feed_type_name", "batch_code", "usage_date", "quantity", "unit"],
    example: ["Broiler Starter", "Example Brand", "B-2026-001", "2026-01-03", "2.5", "bag", "Daily feeding"],
  },
  "egg-collections": {
    label: "Layer Egg Collections", version: "1.0",
    headers: ["batch_code", "record_date", "good_eggs", "cracked_eggs", "notes"],
    required: ["batch_code", "record_date", "good_eggs", "cracked_eggs"],
    example: ["L-2026-001", "2026-01-15", "850", "12", "Replace or remove this example row"],
  },
  "broiler-weights": {
    label: "Broiler Weight Records", version: "1.0",
    headers: ["batch_code", "record_date", "sample_quantity", "total_weight_kg", "notes"],
    required: ["batch_code", "record_date", "sample_quantity", "total_weight_kg"],
    example: ["B-2026-001", "2026-01-15", "10", "18.500", "Replace or remove this example row"],
  },
  sales: {
    label: "Sales",
    version: "1.0",
    headers: ["external_reference", "batch_code", "sale_type", "sale_date", "customer_name", "quantity", "unit_price_naira", "confirmed_below_target"],
    required: ["external_reference", "batch_code", "sale_type", "sale_date", "customer_name", "quantity", "unit_price_naira"],
    example: ["GRANTINO-2026-0001", "L-2026-001", "EGG", "2026-01-15", "Example Customer", "2", "9000.00", "false"],
  },
  customers: {
    label: "Customers",
    version: "1.0",
    headers: ["name", "phone", "notes"],
    required: ["name"],
    example: ["Example Customer", "08000000000", "Replace or remove this example row"],
  },
  suppliers: {
    label: "Suppliers",
    version: "1.0",
    headers: ["name", "phone", "email", "address", "notes"],
    required: ["name"],
    example: ["Example Feed Supplier", "08000000000", "supplier@example.test", "Example address", "Replace or remove this example row"],
  },
  "daily-records": {
    label: "Daily Records",
    version: "1.0",
    headers: ["batch_code", "record_date", "notes", "water_entries"],
    required: ["batch_code", "record_date"],
    example: ["B-2026-001", "2026-01-16", "Replace or remove this example row", "25:4;75:2"],
  },
  mortality: {
    label: "Mortality",
    version: "1.0",
    headers: ["batch_code", "event_date", "quantity", "reason", "notes"],
    required: ["batch_code", "event_date", "quantity"],
    example: ["B-2026-001", "2026-01-16", "2", "Disease", "Replace or remove this example row"],
  },
  culling: {
    label: "Culling",
    version: "1.0",
    headers: ["batch_code", "event_date", "quantity", "reason", "notes"],
    required: ["batch_code", "event_date", "quantity"],
    example: ["B-2026-001", "2026-01-16", "1", "Poor growth", "Replace or remove this example row"],
  },
};

export function encodeCsv(rows) {
  return rows.map(row => row.map(value => {
    // Keep generated reports safe to open in spreadsheet software. Imported
    // values are data, never formulas.
    let text = String(value ?? "");
    if (/^[=+@-]/.test(text.trimStart())) text = "'" + text;
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }).join(",")).join("\r\n") + "\r\n";
}

export function downloadCsvTemplate(moduleKey) {
  const template = CSV_TEMPLATES[moduleKey];
  if (!template) throw new Error("Choose a supported import module.");
  const csv = encodeCsv([template.headers, template.example]);
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `pomas-${moduleKey}-template-v${template.version}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function parseCsv(text) {
  const source = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quoted = false, closedQuote = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { cell += '"'; i += 1; }
        else { quoted = false; closedQuote = true; }
      } else cell += char;
      if (cell.length > MAX_CELL_CHARS) throw new Error(`CSV cell exceeds the ${MAX_CELL_CHARS.toLocaleString()} character limit.`);
      continue;
    }
    if (closedQuote && char !== "," && char !== "\r" && char !== "\n" && char !== " " && char !== "\t") {
      throw new Error(`Malformed CSV quoting near character ${i + 1}.`);
    }
    if (char === '"') {
      if (cell.length !== 0 || closedQuote) throw new Error(`Malformed CSV quoting near character ${i + 1}.`);
      quoted = true;
    } else if (char === ",") { row.push(cell); cell = ""; closedQuote = false; }
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell); cell = ""; closedQuote = false;
      if (row.some(value => value.trim() !== "")) rows.push(row);
      row = [];
      if (rows.length > MAX_DATA_ROWS + 1) throw new Error(`CSV exceeds the ${MAX_DATA_ROWS} data-row limit.`);
    } else if (!closedQuote) cell += char;
    if (cell.length > MAX_CELL_CHARS) throw new Error(`CSV cell exceeds the ${MAX_CELL_CHARS.toLocaleString()} character limit.`);
  }
  if (quoted) throw new Error("Malformed CSV: a quoted cell was not closed.");
  if (cell.length || row.length || closedQuote) {
    row.push(cell);
    if (row.some(value => value.trim() !== "")) rows.push(row);
  }
  if (rows.length > MAX_DATA_ROWS + 1) throw new Error(`CSV exceeds the ${MAX_DATA_ROWS} data-row limit.`);
  return rows;
}

async function readUtf8File(file) {
  if (typeof file.arrayBuffer === "function") {
    let decoded;
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      throw new Error("The CSV file is not valid UTF-8. Save it as UTF-8 and try again.");
    }
    return decoded;
  }
  // Test doubles and older File-like integrations may expose text() only.
  return file.text();
}

export async function inspectCsvFile(file, moduleKey) {
  if (!file) throw new Error("Choose a CSV file first.");
  if (!Number.isFinite(file.size) || file.size > MAX_FILE_BYTES) throw new Error("CSV file exceeds the 2 MB limit.");
  const template = CSV_TEMPLATES[moduleKey];
  if (!template) throw new Error("Choose a supported import module.");
  const rows = parseCsv(await readUtf8File(file));
  if (!rows.length) throw new Error("The CSV file is empty.");
  const headers = rows[0].map(value => value.replace(/^\uFEFF/, "").trim());
  // Treat harmless spreadsheet header formatting differences consistently:
  // BOM, casing, surrounding whitespace, spaces, and hyphens.
  const normalizedHeaders = headers.map(value => value.toLocaleLowerCase("en").replace(/[\s-]+/g, "_"));
  if (normalizedHeaders.some(value => !value)) throw new Error("The CSV contains an empty column header.");
  if (new Set(normalizedHeaders).size !== normalizedHeaders.length) throw new Error("The CSV contains duplicate column headers.");
  const templateHeaders = template.headers.map(value => value.toLocaleLowerCase("en"));
  const missing = template.headers.filter(header => !normalizedHeaders.includes(header.toLocaleLowerCase("en")));
  const unexpected = normalizedHeaders.filter(header => !templateHeaders.includes(header));
  if (missing.length || unexpected.length) {
    throw new Error([missing.length ? `Missing columns: ${missing.join(", ")}.` : "", unexpected.length ? `Unexpected columns: ${unexpected.join(", ")}.` : ""].filter(Boolean).join(" "));
  }
  if (headers.length !== template.headers.length) throw new Error("CSV headers do not match this template.");
  const indexes = Object.fromEntries(normalizedHeaders.map((header, index) => [header, index]));
  const seen = new Set();
  const seenCodes = new Set();
  const records = rows.slice(1).map((values, index) => {
    const record = Object.fromEntries(template.headers.map(header => [header, (values[indexes[header]] ?? "").trim()]));
    const errors = [];
    if (values.length !== headers.length) errors.push(`Expected ${headers.length} columns, found ${values.length}.`);
    for (const required of template.required) if (!record[required]) errors.push(`${required} is required.`);
    const key = typeof record.name === "string" ? record.name.toLocaleLowerCase("en") : "";
    const duplicate = Boolean(key && seen.has(key));
    if (duplicate) errors.push("Duplicate name within this file.");
    if (key) seen.add(key);
    if (moduleKey === "houses") {
      const code = record.code.toLocaleUpperCase();
      if (code && seenCodes.has(code)) errors.push("Duplicate house/pen code within this file.");
      if (code) seenCodes.add(code);
    }
    return { rowNumber: index + 2, record, errors, duplicate, valid: errors.length === 0 };
  });
  return {
    moduleKey,
    templateVersion: template.version,
    totalRows: records.length,
    validRows: records.filter(row => row.valid).length,
    invalidRows: records.filter(row => !row.valid).length,
    duplicateRows: records.filter(row => row.duplicate).length,
    rows: records,
  };
}

export function csvErrorReport(preview) {
  const rows = [["row", "status", "errors", "warnings", ...CSV_TEMPLATES[preview.moduleKey].headers]];
  for (const item of preview.rows) {
    rows.push([item.rowNumber, item.duplicate || item.existingDuplicate ? "duplicate (skipped)" : item.valid ? "valid" : "invalid", item.errors.join("; ") || (item.duplicate || item.existingDuplicate ? "Exact duplicate will be skipped." : ""), (item.warnings || []).join("; "), ...CSV_TEMPLATES[preview.moduleKey].headers.map(header => item.record[header])]);
  }
  return encodeCsv(rows);
}

export const CSV_IMPORT_LIMITS = { maxFileBytes: MAX_FILE_BYTES, maxDataRows: MAX_DATA_ROWS, maxCellChars: MAX_CELL_CHARS };
