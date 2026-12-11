import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { parseIntakeWorkbook } from '../src/services/selection-intake-contract.js';

const book = new ExcelJS.Workbook();
const sheet = book.addWorksheet('选品库');
sheet.addRow(['商品标题','商品ID','商品链接','商品价格','平台']);
sheet.addRow(['商品甲','123456',{text:'打开商品',hyperlink:'https://detail.1688.com/offer/123456.html'},'￥12.50','1688']);
sheet.addRow(['商品乙','234567','', '8-12','1688']);
sheet.addRow(['商品丙','345678','', '', '其他平台']);
const image = book.addImage({buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5V8AAAAASUVORK5CYII=','base64'),extension:'png'});
sheet.addImage(image,{tl:{col:5,row:1},ext:{width:20,height:20}});
const { rows } = await parseIntakeWorkbook(await book.xlsx.writeBuffer(),'原始选品库.xlsx');
assert.equal(rows.length,3);
assert.equal(rows[0].source.platformId,'123456');
assert.equal(rows[0].referencePrice,12.5);
assert.equal(rows[0].images.length,1);
assert.equal(rows[1].source.url,'https://detail.1688.com/offer/234567.html');
assert.equal(rows[1].referencePrice,null);
assert.equal(rows[1].sourceFacts.referencePrice,'8-12');
assert.ok(rows[1].warning);
assert.equal(rows[1].error,undefined);
assert.equal(rows[2].source,null,'不能把其他平台商品ID推断为1688商品');
console.log('PASS: 原始列名、超链接、嵌入图、明确平台ID补链接、价格区间保留及跨平台保护');

// Adjacent IDs beyond 2^53 and leading zeros must survive both import and export.
const ids = ['9902026121186008', '9902026121186009', '000123456789012345678901234567890'];
const csv = '商品标题,商品ID,商品链接,平台,所属分组,商品价格\n' + ids.map((id,i) =>
  `"超长ID,商品${i}",${id},${i===0 ? `https://detail.1688.com/offer/${id}.html` : ''},1688,86000,12.50`).join('\n');
const exact = (await parseIntakeWorkbook(Buffer.from(csv),'超长ID.csv')).rows;
assert.equal(exact.length, ids.length);
for (const [i,row] of exact.entries()) {
  assert.equal(row.sourceFacts.platformId,ids[i]);
  assert.equal(row.source.platformId,ids[i]);
  assert.equal(row.source.url,`https://detail.1688.com/offer/${ids[i]}.html`);
  assert.equal(row.sourceFacts.group,'86000');
  assert.equal(row.referencePrice,12.5);
}
assert.equal(new Set(exact.map(r=>r.source.key)).size,ids.length);
const exportBook = new ExcelJS.Workbook();
const exportSheet = exportBook.addWorksheet('选品资料');
exportSheet.addRow(['商品标题','商品ID','商品链接','平台']);
exact.forEach(r=>exportSheet.addRow([r.title,r.sourceFacts.platformId,r.source.url,'1688']));
for(const [filename,bytes] of [['roundtrip.csv',await exportBook.csv.writeBuffer()],['roundtrip.xlsx',await exportBook.xlsx.writeBuffer()]]) {
  const back=(await parseIntakeWorkbook(bytes,filename)).rows;
  assert.deepEqual(back.map(r=>r.sourceFacts.platformId),ids);
  assert.deepEqual(back.map(r=>r.source.platformId),ids);
}
console.log('PASS: CSV long IDs, adjacent IDs, leading zeros, quoted fields, numeric conversion and CSV/XLSX roundtrip');
