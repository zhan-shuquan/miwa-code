const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function fieldInput(f, value, attribute = "data-field", layoutField = {}) {
    const id = esc(f.id),
      val = value ?? "";
    if (f.readOnly)
      return `<input ${attribute}="${id}" value="${esc(val)}" readonly aria-readonly="true" placeholder="${f.id === "custom_库存类型" ? "待判定" : f.id === "item_code" ? "待生成" : "待ERP回传"}" title="系统自动关联 · 只读">`;
    if (f.display === "radio")
      return (
        '<span class="sw-radio">' +
        f.options
          .map(
            (v) =>
              `<label><input type="radio" name="${id}" ${attribute}="${id}" value="${esc(v)}" ${v === val ? "checked" : ""}>${esc(v)}</label>`,
          )
          .join("") +
        "</span>"
      );
    if (f.type === "textarea")
      return (
        "<textarea " +
        attribute +
        '="' +
        id +
        '" rows="' +
        (layoutField.rows || 3) +
        '" placeholder="' +
        esc(f.placeholder || "") +
        '" data-auto-grow>' +
        esc(val) +
        "</textarea>"
      );
    if (f.type === "select")
      return `<select ${attribute}="${id}"><option value="">请选择</option>${val && !f.options.includes(val) ? `<option value="${esc(val)}" selected disabled>${esc(val)}（历史值，已停用）</option>` : ''}${f.options.map((v) => `<option ${v === val ? "selected" : ""} value="${esc(v)}">${esc(f.optionLabels?.[v] || v)}</option>`).join("")}</select>`;
    const choices = f.type === "text" && f.options?.length;
    return `<input ${attribute}="${id}" type="${f.type === "number" ? "number" : f.type === "url" ? "url" : "text"}" ${f.type === "number" ? 'min="0" step="any"' : ""} ${choices ? 'list="sw-options-' + id + '"' : ""} value="${esc(val)}">${choices ? '<datalist id="sw-options-' + id + '">' + f.options.map((v) => '<option value="' + esc(v) + '"></option>').join("") + "</datalist>" : ""}`;
  }
