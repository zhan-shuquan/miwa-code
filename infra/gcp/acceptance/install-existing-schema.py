"""Install metadata only into a new, isolated empty ERP. Never restore data."""
import os,json,pathlib,frappe
os.chdir('/home/frappe/frappe-bench/sites')
frappe.init(site='frontend',sites_path='/home/frappe/frappe-bench/sites');frappe.connect()
assert frappe.db.sql('SELECT DATABASE()')[0][0]=='restore_verify'
assert frappe.conf.db_host=='127.0.0.1'
frappe.set_user('Administrator')
assert not frappe.db.count('Item'), 'Empty candidate ERP required before schema installation'
metadata=json.loads(pathlib.Path('/tmp/isolated-schema.private.json').read_text())
for module in sorted(set(d['module'] for d in metadata['doctypes'])):
    if not frappe.db.exists('Module Def',module):
        frappe.get_doc({'doctype':'Module Def','module_name':module,'app_name':'miwa_ai','custom':1}).insert(ignore_permissions=True)
# Preserve normal schema validation and install referenced types before dependants.
pending=[d for d in metadata['doctypes'] if not frappe.db.exists('DocType',d['name'])]
while pending:
    progressed=False
    for d in list(pending):
        assert d['name'].startswith(('MIWA','AIONE')) and d.get('custom')
        refs=[f.get('options') for f in d['fields'] if f['fieldtype'] in ['Link','Table','Table MultiSelect']]
        if any(r!=d['name'] and not frappe.db.exists('DocType',r) for r in refs):continue
        doc=frappe.get_doc(d)
        for child in doc.get_all_children():
            child.name=None
            child.__islocal=1
        doc.insert(ignore_permissions=True)
        pending.remove(d);progressed=True
    if not progressed:raise RuntimeError('Unresolved custom schema dependencies: '+','.join(d['name'] for d in pending))
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields
by_type={}
for d in metadata['customFields']:
    assert d['dt'] in ['Item','Item Group','Employee','Company','File']
    value={k:v for k,v in d.items() if k not in ['name','doctype','dt','docstatus','idx']}
    by_type.setdefault(d['dt'],[]).append(value)
create_custom_fields(by_type,ignore_validate=True)
frappe.db.commit()
print(json.dumps({'schemaOnly':True,'customDocTypes':len(metadata['doctypes']),'customFields':len(metadata['customFields']),'items':frappe.db.count('Item')}))
frappe.destroy()
