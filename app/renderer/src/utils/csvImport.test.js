import { describe, expect, it } from "vitest";
import { CSV_TEMPLATES, encodeCsv, inspectCsvFile, parseCsv } from "./csvImport.js";

function csvFile(content, name = "customers.csv") {
  const bytes = new TextEncoder().encode(content);
  return {
    name,
    size: bytes.length,
    text: async () => content,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

describe("parseCsv", () => {
  it("supports BOM, quoted commas, escaped quotes, embedded newlines, and CRLF", () => {
    expect(parseCsv('\uFEFFname,notes\r\n"Smith, Ltd","said ""hello""\r\nagain"\r\n')).toEqual([
      ["name", "notes"], ["Smith, Ltd", 'said "hello"\r\nagain'],
    ]);
  });

  it("ignores blank lines and preserves empty cells including a trailing empty cell", () => {
    expect(parseCsv("a,b\n\n1,\n2,")).toEqual([["a", "b"], ["1", ""], ["2", ""]]);
  });

  it("rejects unterminated, misplaced, and malformed quoted cells", () => {
    expect(() => parseCsv('name\n"unfinished')).toThrow(/not closed/);
    expect(() => parseCsv('"a"x,b')).toThrow(/Malformed CSV quoting/);
    expect(() => parseCsv('ab"cd,ef')).toThrow(/Malformed CSV quoting/);
  });

  it("encodes commas, quotes, and line breaks using CSV quoting", () => {
    expect(encodeCsv([["a", "b"], ["x,y", 'say "hi"']])).toBe('a,b\r\n"x,y","say ""hi"""\r\n');
  });

  it("neutralizes spreadsheet formulas in generated error reports", () => {
    expect(encodeCsv([["=HYPERLINK(\"https://example.test\")", "-1", "+2", "@SUM(A1)"]]))
      .toBe('"\'=HYPERLINK(""https://example.test"")",\'-1,\'+2,\'@SUM(A1)\r\n');
  });

  it("rejects cells larger than the configured limit", () => {
    expect(() => parseCsv("x".repeat(10_001))).toThrow(/character limit/);
  });
});

describe("batch opening template", () => {
  it("defines a versioned batch template using human-readable house and supplier references", async () => {
    expect(CSV_TEMPLATES.batches.version).toBe("1.0");
    expect(CSV_TEMPLATES.batches.headers).toEqual([
      "type", "placement_date", "house_code", "initial_bird_count", "population_count_status",
      "supplier_name", "purchase_cost_recorded", "purchase_cost_naira",
    ]);
    const result = await inspectCsvFile(csvFile(
      "type,placement_date,house_code,initial_bird_count,population_count_status,supplier_name,purchase_cost_recorded,purchase_cost_naira\nBROILER,2026-01-15,H-001,1000,ESTIMATED,Daystar Chicks,true,250000.00\n",
    ), "batches");
    expect(result.validRows).toBe(1);
    expect(result.rows[0].record.house_code).toBe("H-001");
  });
});

describe("historical operational templates", () => {
  it("defines versioned daily-record, mortality, and culling templates using stable batch codes", async () => {
    expect(CSV_TEMPLATES["daily-records"].version).toBe("1.0");
    expect(CSV_TEMPLATES["daily-records"].headers).toEqual(["batch_code", "record_date", "notes", "water_entries"]);
    expect(CSV_TEMPLATES.mortality.headers).toEqual(["batch_code", "event_date", "quantity", "reason", "notes"]);
    expect(CSV_TEMPLATES.culling.headers).toEqual(CSV_TEMPLATES.mortality.headers);
    const result = await inspectCsvFile(csvFile("batch_code,event_date,quantity,reason,notes\nB-2026-001,2026-01-16,2,Disease,\n"), "mortality");
    expect(result.validRows).toBe(1);
    expect(result.rows[0].record.batch_code).toBe("B-2026-001");
  });
});

describe("historical production templates", () => {
  it("defines versioned layer egg and broiler weight templates with stable batch codes", async () => {
    expect(CSV_TEMPLATES["egg-collections"].version).toBe("1.0");
    expect(CSV_TEMPLATES["egg-collections"].headers).toEqual([
      "batch_code", "record_date", "good_eggs", "cracked_eggs", "notes",
    ]);
    expect(CSV_TEMPLATES["broiler-weights"].version).toBe("1.0");
    expect(CSV_TEMPLATES["broiler-weights"].headers).toEqual([
      "batch_code", "record_date", "sample_quantity", "total_weight_kg", "notes",
    ]);
    const eggs = await inspectCsvFile(csvFile(
      "batch_code,record_date,good_eggs,cracked_eggs,notes\nL-2026-001,2026-01-15,850,12,Historical collection\n",
    ), "egg-collections");
    expect(eggs.validRows).toBe(1);
    expect(eggs.rows[0].record.good_eggs).toBe("850");
    const weights = await inspectCsvFile(csvFile(
      "batch_code,record_date,sample_quantity,total_weight_kg,notes\nB-2026-001,2026-01-15,10,18.500,Historical sample\n",
    ), "broiler-weights");
    expect(weights.validRows).toBe(1);
    expect(weights.rows[0].record.total_weight_kg).toBe("18.500");
  });
});

describe("historical feed templates", () => {
  it("defines versioned purchase and usage templates with naira and stable references", async () => {
    expect(CSV_TEMPLATES["feed-purchases"].version).toBe("1.0");
    expect(CSV_TEMPLATES["feed-purchases"].headers).toEqual([
      "feed_type_name", "feed_type_brand", "supplier_name", "purchase_date", "quantity", "unit", "total_cost_naira",
    ]);
    expect(CSV_TEMPLATES["feed-usage"].headers).toEqual([
      "feed_type_name", "feed_type_brand", "batch_code", "usage_date", "quantity", "unit", "reason",
    ]);
    expect(CSV_TEMPLATES["feed-purchases"].required).not.toContain("feed_type_brand");
    expect(CSV_TEMPLATES["feed-usage"].required).not.toContain("feed_type_brand");
    const result = await inspectCsvFile(csvFile(
      "feed_type_name,feed_type_brand,supplier_name,purchase_date,quantity,unit,total_cost_naira\nStarter,, ,2026-01-01,2.5,bag,1600.25\n",
    ), "feed-purchases");
    expect(result.validRows).toBe(1);
    expect(result.rows[0].record.total_cost_naira).toBe("1600.25");
  });
});

describe("historical sales template", () => {
  it("defines a versioned sales template with stable external references and only supported sale fields", async () => {
    expect(CSV_TEMPLATES.sales.version).toBe("1.0");
    expect(CSV_TEMPLATES.sales.headers).toEqual([
      "external_reference", "batch_code", "sale_type", "sale_date", "customer_name",
      "quantity", "unit_price_naira", "confirmed_below_target",
    ]);
    expect(CSV_TEMPLATES.sales.required).not.toContain("confirmed_below_target");
    const result = await inspectCsvFile(csvFile(
      "external_reference,batch_code,sale_type,sale_date,customer_name,quantity,unit_price_naira,confirmed_below_target\nGRANTINO-2026-0001,L-2026-001,EGG,2026-01-15,Market Buyer,2,9000.00,false\n",
    ), "sales");
    expect(result.validRows).toBe(1);
    expect(result.rows[0].record.sale_type).toBe("EGG");
    expect(result.rows[0].record.external_reference).toBe("GRANTINO-2026-0001");

    const withoutOptionalColumn = await inspectCsvFile(csvFile(
      "external_reference,batch_code,sale_type,sale_date,customer_name,quantity,unit_price_naira\\nGRANTINO-2026-0002,L-2026-001,EGG,2026-01-16,Market Buyer,1,9000.00\\n",
    ), "sales");
    expect(withoutOptionalColumn.validRows).toBe(1);
  });
});

describe("inspectCsvFile", () => {
  it("reports required-field and duplicate-name errors with source row numbers", async () => {
    const file = csvFile("name,phone,notes\nAda,1,\nada,2,\n,3,\n");
    const result = await inspectCsvFile(file, "customers");
    expect(result.totalRows).toBe(3);
    expect(result.validRows).toBe(1);
    expect(result.invalidRows).toBe(2);
    expect(result.duplicateRows).toBe(1);
    expect(result.rows[1].errors).toContain("Duplicate name within this file.");
    expect(result.rows[2].errors).toContain("name is required.");
  });

  it("accepts header casing differences while mapping fields to the template", async () => {
    const result = await inspectCsvFile(csvFile("NAME,Phone,Notes\nAda,1,ok\n"), "customers");
    expect(result.validRows).toBe(1);
    expect(result.rows[0].record).toEqual({ name: "Ada", phone: "1", notes: "ok" });
  });

  it("normalizes BOM, spaces, hyphens, and casing in health CSV headers", async () => {
    const result = await inspectCsvFile(csvFile(
      "\uFEFFBATCH CODE,Record Date,Condition Problem,Description,Action\nB-2026-001,2026-01-15,Coughing,Several birds coughing,Observe\n",
    ), "health");
    expect(result.validRows).toBe(1);
    expect(result.rows[0].record).toEqual({
      batch_code: "B-2026-001",
      record_date: "2026-01-15",
      condition_problem: "Coughing",
      description: "Several birds coughing",
      action: "Observe",
    });
  });

  it("rejects duplicate headers regardless of case and rejects missing/unexpected headers", async () => {
    await expect(inspectCsvFile(csvFile("name,NAME,notes\nAda,Ada,ok\n"), "customers"))
      .rejects.toThrow(/duplicate column headers/i);
    await expect(inspectCsvFile(csvFile("name,other\nAda,x\n"), "customers"))
      .rejects.toThrow(/Missing columns.*Unexpected columns/);
  });

  it("rejects invalid UTF-8 instead of silently replacing invalid bytes", async () => {
    const invalid = new Uint8Array([0x6e, 0x61, 0x6d, 0x65, 0x2c, 0xff]);
    const file = { name: "bad.csv", size: invalid.length, arrayBuffer: async () => invalid.buffer };
    await expect(inspectCsvFile(file, "customers")).rejects.toThrow(/not valid UTF-8/);
  });

  it("rejects oversized files and unknown modules", async () => {
    await expect(inspectCsvFile({ size: 2 * 1024 * 1024 + 1 }, "customers"))
      .rejects.toThrow(/2 MB limit/);
    await expect(inspectCsvFile(csvFile("name\nAda\n"), "unknown-module"))
      .rejects.toThrow(/supported import module/);
  });
});
