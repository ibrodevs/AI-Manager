import { crc32 } from "node:zlib";

// A real, synthetic, single-sheet OOXML archive. ZIP STORE keeps the XML readable
// here and avoids shipping binary data, private workbooks or another dependency.
export function serviceWorkbook(kind: "plain" | "formula" | "hidden") {
  const base = "http://schemas.openxmlformats.org";
  const rel = base + "/officeDocument/2006/relationships";
  const book = base + "/spreadsheetml/2006/main";
  const types = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const link = (type: string, part: string) =>
    '<Relationships xmlns="' + base + '/package/2006/relationships"><Relationship Id="rId1" Type="' +
    rel + "/" + type + '" Target="' + part + '"/></Relationships>';
  const text = (ref: string, value: string) => '<c r="' + ref + '" t="inlineStr"><is><t>' + value + "</t></is></c>";
  const contents = {
    "[Content_Types].xml": '<Types xmlns="' + base + '/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="' + types + 'sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + types + 'worksheet+xml"/></Types>',
    "_rels/.rels": link("officeDocument", "xl/workbook.xml"),
    "xl/_rels/workbook.xml.rels": link("worksheet", "worksheets/sheet1.xml"),
    "xl/workbook.xml": '<workbook xmlns="' + book + '" xmlns:r="' + rel +
      '"><sheets><sheet name="Services" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/worksheets/sheet1.xml": '<worksheet xmlns="' + book + '"><sheetData><row r="1">' +
      text("A1", "Цена") + text("B1", "Минуты") + text("C1", "Название") + '</row><row r="2"' +
      (kind === "hidden" ? ' hidden="1"' : "") + '><c r="A2" t="n">' +
      (kind === "formula" ? "<f>20+3.45</f>" : "") + '<v>23.45</v></c><c r="B2" t="n"><v>30</v></c>' +
      text("C2", "XLSX Мастерская") + "</row></sheetData></worksheet>",
  };
  const records: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const [part, source] of Object.entries(contents)) {
    const name = Buffer.from(part), bytes = Buffer.from(source);
    const entry = Buffer.alloc(30), directory = Buffer.alloc(46);
    entry.writeUInt32LE(0x04034b50);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(33, 12); // 1980-01-01
    entry.writeUInt32LE(crc32(bytes), 14);
    entry.writeUInt32LE(bytes.length, 18);
    entry.writeUInt32LE(bytes.length, 22);
    entry.writeUInt16LE(name.length, 26);
    directory.writeUInt32LE(0x02014b50);
    directory.writeUInt16LE(20, 4);
    entry.copy(directory, 6, 4);
    directory.writeUInt32LE(offset, 42);
    records.push(entry, name, bytes);
    index.push(directory, name);
    offset += entry.length + name.length + bytes.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(index.length / 2, 8);
  end.writeUInt16LE(index.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...records, directory, end]);
}
