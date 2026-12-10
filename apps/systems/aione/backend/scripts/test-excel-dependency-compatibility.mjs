import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import ExcelJS from 'exceljs';
const book=new ExcelJS.Workbook();
const sheet=book.addWorksheet('SKU');
sheet.addRow(['SKU','采购价']);
sheet.addRow(['isolated-only',1.9]);
sheet.addConditionalFormatting({ref:'B2',rules:[{type:'dataBar',cfvo:[{type:'min'},{type:'max'}],color:{argb:'FF008060'}}]});
const bytes=await book.xlsx.writeBuffer();
const readback=new ExcelJS.Workbook();
await readback.xlsx.load(bytes);
assert.equal(readback.getWorksheet('SKU').getCell('A2').value,'isolated-only');
assert.equal(readback.getWorksheet('SKU').getCell('B2').value,1.9);
const reader=new ExcelJS.stream.xlsx.WorkbookReader(Readable.from([bytes]),{sharedStrings:'cache',worksheets:'emit'});
const rows=[];
for await(const worksheet of reader)for await(const row of worksheet)rows.push(row.values);
assert.equal(rows[1][1],'isolated-only');
assert.equal(rows[1][2],1.9);
console.log('PASS ExcelJS conditional-format UUID, buffered XLSX roundtrip and unzipper streaming reader');

// Native streams may deliver a whole archive at once or in tiny chunks. Both
// must preserve every sheet and the final row after writable input finishes.
const multi = new ExcelJS.Workbook();
for (const name of ['商品资料', 'SKU']) {
  const tab = multi.addWorksheet(name);
  for (let i=0; i<600; i++) tab.addRow([`${name}-${i}`, i / 10]);
}
const multiBytes = Buffer.from(await multi.xlsx.writeBuffer());
for (const chunkSize of [multiBytes.length, 97]) {
  const chunks = [];
  for (let offset=0; offset<multiBytes.length; offset+=chunkSize) chunks.push(multiBytes.subarray(offset, offset+chunkSize));
  const streamed = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from(chunks));
  const seen = [];
  for await (const tab of streamed) {
    const values = [];
    for await (const row of tab) values.push(row.values);
    assert.equal(values.length, 600);
    assert.equal(values[599][1], `${tab.name}-599`);
    seen.push(tab.name);
  }
  assert.deepEqual(seen, ['商品资料', 'SKU']);
}
console.log('PASS complete multi-sheet streaming with whole-buffer and fragmented input');
