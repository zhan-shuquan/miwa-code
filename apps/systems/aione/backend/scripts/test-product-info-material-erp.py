"""Read-only ERP metadata/native Select validation; candidate function arrives via stdin.
Does not import/replace the deployed intake function and never inserts an Item.
"""
import ast,sys,os,json,frappe
source=sys.stdin.read()
tree=ast.parse(source)
function=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='material_inputs')
scope={}
exec(compile(ast.Module(body=[function],type_ignores=[]),'candidate-material-inputs','exec'),scope)
os.chdir('/home/frappe/frappe-bench/sites')
frappe.init(site='miwa-dev.localhost',sites_path='/home/frappe/frappe-bench/sites');frappe.connect()
try:
 field=frappe.get_meta('Item').get_field('custom_主要材质1')
 assert field.fieldtype=='Select' and not field.reqd
 options=(field.options or '').splitlines()
 cases=[({},''),({'custom_miwa_auxiliary_info':'材质：ABS'},'ABS'),
  ({'custom_miwa_auxiliary_info':'主要材质：棉\n材质：ABS'},'棉'),
  ({'custom_miwa_auxiliary_info':'材质：ABS+不锈钢'},''),
  ({'custom_miwa_auxiliary_info':'材质：棉\n材质：ABS'},''),
  ({'custom_主要材质1':'未知人工材质','materialManual':True},''),
  ({'custom_主要材质1':'不锈钢','materialManual':True,'custom_miwa_auxiliary_info':'材质：ABS'},'不锈钢'),
  ({'custom_主要材质1':'','materialManual':True,'custom_miwa_auxiliary_info':'材质：ABS'},''),
  ({'custom_主要材质1':'cotton','materialManual':True},'棉'),
  ({'custom_主要材质1':'不确定','materialManual':True},'不确定')]
 for data,expected in cases:
  result=scope['material_inputs'](data,options)
  assert result['custom_主要材质1']==expected,(data,result)
  if data.get('custom_miwa_auxiliary_info'): assert data['custom_miwa_auxiliary_info'] in result['custom_miwa_auxiliary_info']
  if data.get('custom_主要材质1') and data['custom_主要材质1']!=expected: assert data['custom_主要材质1'] in result['custom_miwa_auxiliary_info']
  doc=frappe.new_doc('Item');doc.custom_主要材质1=expected;doc._validate_selects()
 print(json.dumps({'passed':len(cases),'field':field.fieldname,'type':field.fieldtype,'required':field.reqd,'emptyNativeSelect':'accepted','productionWrites':0},ensure_ascii=False))
finally: frappe.db.rollback();frappe.destroy()
