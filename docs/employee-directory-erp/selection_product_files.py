"""ERP-authoritative local product directory contract. Never starts automation."""
import json
import re
from pathlib import Path
import frappe
from miwa_ai.employee_master import require_directory_access
from miwa_ai import product_paths


def install():
    require_directory_access()
    from frappe.custom.doctype.custom_field.custom_field import create_custom_fields
    create_custom_fields({product_paths.CONFIG: [
        dict(fieldname='custom_selection_directory_map', label='货号前缀与员工商品目录', fieldtype='Code', options='JSON',
             description='管理员核实的前缀与根目录下员工目录映射；不根据姓名或文件夹名称推断。'),
        dict(fieldname='custom_selection_template', label='选品资料模板文件名', fieldtype='Data', default='快速数据录入.xlsx'),
    ]}, update=True)


def prepare(payload):
    require_directory_access()
    if any(payload.get(k) is not False for k in ('allowPublish','allowPaidAI','allowEmail')):
        raise ValueError('商品资料保存不得授权外部自动化')
    code = payload['data']['item_code']
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,64}', code):
        raise ValueError('正式商品货号无效')
    reserved = frappe.db.get_value('MIWA Item Code Reservation', {'selection_id':payload['selectionId']}, ['item_code','member_id'], as_dict=True)
    if not reserved or reserved.item_code != code:
        raise ValueError('选品记录与ERP预留货号不一致')
    if not frappe.db.exists('Employee', {'custom_miwa_member_id':payload.get('owner') or reserved.member_id, 'status':'Active'}):
        raise ValueError('商品负责人没有有效ERP员工档案')
    config = product_paths.settings()
    mapping = json.loads(config.get('custom_selection_directory_map') or '{}')
    prefixes = [p for p in mapping if re.fullmatch(re.escape(p)+r'\d+',code,re.I)]
    if len(prefixes) != 1:
        raise ValueError('请管理员配置该正式货号前缀的商品目录')
    prefix = prefixes[0]
    relative = mapping[prefix]
    if not isinstance(relative,str) or relative in ('.','..') or any(x in relative for x in ('/','\\',':')):
        raise ValueError('员工商品目录必须是根目录下的单层目录')
    from miwa_ai.employee_product_directory import check_directory
    check_directory(relative)
    base = Path(product_paths.root())
    employee = base/relative
    if not employee.is_dir() or employee.is_symlink() or not employee.resolve().is_relative_to(base):
        raise ValueError('已配置员工商品目录不存在或路径异常')
    expected = employee/code
    matches = product_paths.find_folders(base,code)
    if any(p != expected.resolve() for p in matches):
        raise ValueError('正式货号已存在于其他目录，禁止重复创建')
    template = config.get('custom_selection_template') or '快速数据录入.xlsx'
    if Path(template).name != template or any(x in template for x in ('/','\\',':')) or not template.lower().endswith('.xlsx'):
        raise ValueError('商品资料模板配置无效')
    if not (base/template).is_file() or (base/template).is_symlink():
        raise ValueError('已配置商品资料模板不存在')
    skus=[]
    if frappe.db.exists('Item',code):
        from miwa_ai.sku_identity import confirmed_variants
        skus=confirmed_variants(code)
    return dict(root=str(product_paths.windows_root()), prefixDirectories={prefix:relative}, prefix=prefix,
                template=template, reservationVerified=True, containerFolder=str(expected),erpSkus=skus)


def acknowledge(payload, result):
    config = prepare(payload)
    if result.get('state') != 'saved' or result.get('code') != payload['data']['item_code']:
        raise ValueError('商品资料保存结果未通过')
    folder = Path(config['containerFolder'])
    import hashlib
    for entry in result['files']:
        name = entry['name']
        if Path(name).name != name or any(x in name for x in ('/','\\',':')):
            raise ValueError('商品文件名无效')
        path = folder/name
        if path.is_symlink() or not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != entry['sha256']:
            raise ValueError('ERP回读商品文件校验失败')
    item = frappe.db.get_value('Item', {'custom_miwa_selection_id':payload['selectionId']}, ['name','custom_miwa_source_folder'], as_dict=True)
    if item:
        if item.name != result['code'] or item.custom_miwa_source_folder not in (None,'',str(folder)):
            raise ValueError('ERP已有商品目录关联不同，未覆盖')
        frappe.db.set_value('Item',item.name,'custom_miwa_source_folder',str(folder),update_modified=False)
    frappe.db.commit()
    return dict(verified=True, containerFolder=str(folder))
