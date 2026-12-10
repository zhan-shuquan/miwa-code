// Shared bounded CSV reader/writer. Never evaluate imported cells or formulas.
export const CSV_LIMITS=Object.freeze({bytes:2*1024*1024,rows:500,cell:20000});
export function parseCsv(source,{maxRows=CSV_LIMITS.rows+1}={}){
  source=String(source).replace(/^\uFEFF/,'');
  if(new TextEncoder().encode(source).length>CSV_LIMITS.bytes)throw Error('文件不能超过2MB');
  const rows=[];let row=[],cell='',quoted=false,closed=false;
  const pushCell=()=>{if(cell.length>CSV_LIMITS.cell)throw Error('单元格不能超过20000字');row.push(cell);cell='';closed=false;};
  const pushRow=()=>{pushCell();if(row.some(v=>v.trim()))rows.push(row);row=[];if(rows.length>maxRows)throw Error('每次最多导入500行');};
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(quoted){if(ch==='"'){if(source[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=ch;}
    else if(ch==='"'){if(cell||closed)throw Error('CSV引号格式不正确');quoted=true;}
    else if(ch===',')pushCell();
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&source[i+1]==='\n')i++;pushRow();}
    else {if(closed)throw Error('CSV引号后必须为逗号或换行');cell+=ch;}
    if(cell.length>CSV_LIMITS.cell)throw Error('单元格不能超过20000字');
  }
  if(quoted)throw Error('CSV存在未闭合引号');
  if(cell||row.length||closed)pushRow();return rows;
}
export function csvCell(value){
  let s=String(value??'');
  // Spreadsheet apps may evaluate values after whitespace/control characters.
  if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function makeCsv(rows){return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';}
export function downloadCsv(filename,rows){
  const blob=new Blob([makeCsv(rows)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
