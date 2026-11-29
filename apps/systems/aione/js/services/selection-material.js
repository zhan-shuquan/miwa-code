// Conservative supplier-fact recognition. ERP remains the final Select validator.
export function materialSuggestion(auxiliary, options = []) {
  const text = String(auxiliary || '');
  const primary = [...text.matchAll(/(?:^|[\n\r;；])\s*(?:主要材质|主要材料)\s*[:：\t]\s*([^\n\r;；]+)/g)].map(m => m[1].trim());
  const general = [...text.matchAll(/(?:^|[\n\r;；])\s*(?:材质|材料)\s*[:：\t]\s*([^\n\r;；]+)/g)].map(m => m[1].trim());
  const values = primary.length ? primary : general;
  const normalize = s => String(s).normalize('NFKC').trim().toLowerCase();
  const matches = values.map(v => options.filter(o => normalize(o) === normalize(v)));
  return matches.length && matches.every(m => m.length === 1 && m[0] === matches[0][0]) ? matches[0][0] : '';
}
export function materialIsManual(data = {}) {
  return data.materialManual === true || (data.materialManual !== false && !!String(data.custom_主要材质1 || '').trim());
}
