"""Synthetic identity + reviewed configuration, never production business rows."""
import os,json,hashlib,pathlib,frappe
os.chdir('/home/frappe/frappe-bench/sites')
frappe.init(site='frontend',sites_path='/home/frappe/frappe-bench/sites');frappe.connect()
assert frappe.db.sql('SELECT DATABASE()')[0][0]=='restore_verify'
assert frappe.conf.db_host=='127.0.0.1'
frappe.set_user('Administrator')
p=json.loads(pathlib.Path('/tmp/candidate-parameters.private.json').read_text())
assert hashlib.sha256(p['rules']['source'].encode()).hexdigest()==p['rules']['sha256']=='de9b3f839877bf0528f99fbbc44236400d2de32e47b91a8351446c521239ccf1'
assert not frappe.db.count('Item'),'Initial fixture only; existing business records must be preserved'
frappe.flags.miwa_automation_internal=True
for name,parent in [('All Item Groups',''),('Products','All Item Groups')]:
    if not frappe.db.exists('Item Group',name):
        frappe.get_doc(dict(doctype='Item Group',item_group_name=name,parent_item_group=parent,is_group=1)).insert(ignore_permissions=True)
def ensure(kind,name,values):
    if frappe.db.exists(kind,name):return frappe.get_doc(kind,name)
    return frappe.get_doc(dict(doctype=kind,**values)).insert(ignore_permissions=True)
for name in p['uoms']:ensure('UOM',name,dict(uom_name=name))
for name in p['brands']:ensure('Brand',name,dict(brand=name))
for name,value in p['priceLists'].items():ensure('Price List',name,value)
selling=p['settings']['selling_price_list']
ensure('Price List',selling,dict(price_list_name=selling,currency='JPY',selling=1,buying=0,enabled=1))
pending=list(p['categories'])
while pending:
    ready=[x for x in pending if not x.get('parent_item_group') or frappe.db.exists('Item Group',x['parent_item_group'])]
    assert ready,'Unresolved category dependency'
    for x in ready:
        ensure('Item Group',x['name'],dict(item_group_name=x['name'],parent_item_group=x.get('parent_item_group'),is_group=x.get('is_group',0),custom_miwa_default_brand=x.get('custom_miwa_default_brand')))
        pending.remove(x)
for a in p['itemAttributes']:
    ensure('Item Attribute',a['attribute_name'],a)
settings=frappe.get_single('AIONE Cost Settings')
settings.update(p['settings']);settings.save(ignore_permissions=True)
for x in p['exchange']:
    ensure('Currency Exchange',x['name'],dict(date=x['date'],from_currency='CNY',to_currency='JPY',exchange_rate=x['exchange_rate'],for_buying=1,for_selling=1))
ensure('Server Script','AIONE-统一成本定价-TEST',dict(name='AIONE-统一成本定价-TEST',script_type='DocType Event',reference_doctype='Item',doctype_event='Before Validate',script=p['rules']['source'],disabled=0))
rules=frappe.get_all('Server Script',filters={'disabled':0},fields=['name','script'])
assert len(rules)==1 and rules[0].name=='AIONE-统一成本定价-TEST'
assert hashlib.sha256(rules[0].script.encode()).hexdigest()==p['rules']['sha256']
config_path=pathlib.Path('/home/frappe/frappe-bench/sites/common_site_config.json')
config=json.loads(config_path.read_text())
assert config.get('db_host')=='127.0.0.1' and config.get('pause_scheduler')==1
config['server_script_enabled']=True
config_path.write_text(json.dumps(config))
company='AIONE Acceptance'
ensure('Warehouse Type','Transit',dict(name='Transit'))
ensure('Gender','Male',dict(gender='Male'))
ensure('Company',company,dict(company_name=company,abbr='AQA',default_currency='JPY',country='Japan'))
from miwa_ai.employee_product_directory import install as directory_install
from miwa_ai.selection_product_intake import install as intake_install
from miwa_ai.selection_product_files import install as files_install
from miwa_ai.product_path_setup import install as paths_install
from miwa_ai.marker_intake import install as marker_install
directory_install();intake_install();files_install();paths_install();marker_install()
root=pathlib.Path('/home/frappe/frappe-bench/sites/aione-selection-acceptance');(root/'86000').mkdir(parents=True,exist_ok=True)
from openpyxl import Workbook
w=Workbook();w.active.append(['美和ERP字段','人工填写'])
for label in ['采购URL','商品长标题（中文）','单个采购价（CNY）','单个净重（g）','是否上架','是否美工']:
    w.active.append([label,'禁止' if label.startswith('是否') else ''])
w.save(root/'template.xlsx')
from miwa_ai import product_paths
settings=frappe.get_single(product_paths.CONFIG)
settings.enabled=0
settings.auto_publish=0
settings.scan_shortcuts=0
settings.marker_mode=1
settings.marker_depth=2
settings.marker_interval=5
settings.marker_code_pattern=r'^(qat|zsq)\d+$'
settings.root=str(root)
# Preserve the existing ERP Windows-root contract; the cloud adapter maps this
# explicit synthetic root to its separately validated Linux host directory.
settings.windows_root=r'C:\AIONE-Candidate'
settings.custom_selection_directory_map=json.dumps({'zsq':'86000'})
settings.custom_selection_template='template.xlsx'
settings.save(ignore_permissions=True)
existing=frappe.get_all('Employee',filters={'custom_miwa_member_id':'86000'},pluck='name')
assert len(existing)<=1,'Ambiguous candidate employee'
if not existing:
    employee=frappe.get_doc(dict(doctype='Employee',first_name='隔离验收86000',gender='Male',date_of_birth='1990-01-01',date_of_joining='2026-12-10',company=company,status='Active',custom_miwa_member_id='86000',custom_miwa_item_prefix='zsq',custom_miwa_product_directory='86000')).insert(ignore_permissions=True)
else:
    employee=frappe.get_doc('Employee',existing[0]);assert employee.first_name=='隔离验收86000'
frappe.db.commit()
print(json.dumps({'fixture':'synthetic','member':'86000','employeeId':employee.name,'items':frappe.db.count('Item'),'ruleHash':p['rules']['sha256'],'productionRowsImported':0}))
frappe.destroy()
