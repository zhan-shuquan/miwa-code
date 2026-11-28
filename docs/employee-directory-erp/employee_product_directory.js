frappe.ui.form.on('Employee', {
  refresh(frm) {
    if (!frappe.user.has_role('System Manager')) return;
    frm.add_custom_button('选择商品资料目录', async () => {
      const r = await frappe.call({method: 'miwa_ai.employee_product_directory.directories'});
      frappe.prompt({fieldname: 'directory', label: '现有商品资料目录', fieldtype: 'Select', options: r.message, reqd: 1},
        values => frm.set_value('custom_miwa_product_directory', values.directory), '选择目录（保存员工后生效）');
    }, '商品资料');
    if (!frm.is_new()) frm.add_custom_button('校验商品资料目录', async () => {
      if (frm.is_dirty()) return frappe.msgprint('请先保存员工档案');
      const r = await frappe.call({method: 'miwa_ai.employee_product_directory.inspect', args: {employee: frm.doc.name}});
      frappe.msgprint({title: '商品资料目录', message: frappe.utils.escape_html(r.message.directory + '：' + r.message.message)});
    }, '商品资料');
  }
});
