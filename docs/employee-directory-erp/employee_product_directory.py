"""Employee-owned directory configuration; legacy map remains a derived compatibility view."""
import json
import os
from pathlib import Path
import frappe
from miwa_ai import product_paths
from miwa_ai.employee_master import require_directory_access

FIELD = 'custom_miwa_product_directory'
PREFIX = 'custom_miwa_item_prefix'


def check_directory(relative):
    if not isinstance(relative, str) or not relative.strip() or relative != relative.strip() or relative in ('.', '..') or any(c in relative for c in '/\\:'):
        raise ValueError('商品资料目录必须是商品根目录下的单层目录名称')
    base = Path(product_paths.root()).resolve(strict=True)
    folder = base / relative
    if not folder.is_dir() or folder.is_symlink() or not folder.resolve().is_relative_to(base):
        raise ValueError('商品资料目录不存在或路径异常，请管理员检查本地目录')
    if not os.access(folder, os.R_OK | os.X_OK):
        raise ValueError('商品资料目录当前不可读取，请管理员检查；系统不会修改权限')
    return folder


def validate_employee(doc, method=None):
    previous = doc.get_doc_before_save()
    value = doc.get(FIELD) or ''
    changed = not previous or value != (previous.get(FIELD) or '') or doc.get(PREFIX) != previous.get(PREFIX)
    if not changed or (not previous and not value and not doc.get(PREFIX)):
        return
    require_directory_access()
    # Serialize employee/map changes without introducing another source of truth.
    frappe.db.sql("SELECT field FROM tabSingles WHERE doctype=%s FOR UPDATE", (product_paths.CONFIG,))
    prefix = doc.get(PREFIX)
    if prefix and doc.status == 'Active' and not value:
        frappe.throw('请先为有货号前缀的在职员工配置商品资料目录')
    if not value:
        return
    check_directory(value)
    others = frappe.get_all('Employee', filters={'name': ['!=', doc.name]}, fields=['name', FIELD, PREFIX])
    if any((r.get(FIELD) or '').casefold() == value.casefold() for r in others):
        frappe.throw('商品资料目录已经关联其他员工，不能重复绑定')
    oldmap = json.loads(product_paths.settings().get('custom_selection_directory_map') or '{}')
    if prefix and any(p.casefold() == prefix.casefold() and d != value for p, d in oldmap.items()):
        frappe.throw('该前缀已有历史目录映射，不能在员工档案中直接改绑或迁移')
    if previous and previous.get(FIELD) and previous.get(FIELD) != value:
        if frappe.db.exists('MIWA Item Code Reservation', {'member_id': doc.custom_miwa_member_id}):
            frappe.throw('员工已有正式货号，目录变更需要单独审核；历史资料不会迁移')


def update_mapping(doc, method=None):
    prefix, relative = doc.get(PREFIX), doc.get(FIELD)
    if not prefix or not relative:
        return
    frappe.db.sql("SELECT field FROM tabSingles WHERE doctype=%s FOR UPDATE", (product_paths.CONFIG,))
    settings = frappe.get_single(product_paths.CONFIG)
    mapping = json.loads(settings.get('custom_selection_directory_map') or '{}')
    if mapping.get(prefix) == relative:
        return
    mapping[prefix] = relative  # Never remove historical prefix mappings.
    settings.custom_selection_directory_map = json.dumps(mapping, ensure_ascii=False, sort_keys=True)
    settings.save()
    doc.add_comment('Info', '商品资料目录映射已校验并更新；历史目录及资料未移动。')


@frappe.whitelist()
def directories():
    require_directory_access()
    base = Path(product_paths.root())
    return sorted(p.name for p in base.iterdir() if p.is_dir() and not p.is_symlink())


@frappe.whitelist()
def inspect(employee):
    require_directory_access()
    doc = frappe.get_doc('Employee', employee)
    folder = check_directory(doc.get(FIELD))
    mapping = json.loads(product_paths.settings().get('custom_selection_directory_map') or '{}')
    if not doc.get(PREFIX) or mapping.get(doc.get(PREFIX)) != doc.get(FIELD):
        raise ValueError('员工前缀与商品资料目录映射不一致，请保存员工档案后重试')
    return {'valid': True, 'directory': str(product_paths.windows_root() / folder.name),
            'message': '目录与映射校验通过；不代表文件生成或云端同步已经完成。'}


def ready_prefixes():
    require_directory_access()
    mapping = json.loads(product_paths.settings().get('custom_selection_directory_map') or '{}')
    ready = []
    for prefix, relative in mapping.items():
        try:
            check_directory(relative)
            ready.append(prefix)
        except (ValueError, OSError):
            pass
    return ready


def install():
    require_directory_access()
    from frappe.custom.doctype.custom_field.custom_field import create_custom_fields
    create_custom_fields({'Employee': [dict(fieldname=FIELD, label='商品资料目录', fieldtype='Data',
        insert_after=PREFIX, permlevel=9, description='商品根目录下现有员工目录名称。历史商品不随负责人或前缀变化移动。')]}, update=True)
    # Backfill only explicit, verified existing mappings. No folder/name inference.
    mapping = json.loads(product_paths.settings().get('custom_selection_directory_map') or '{}')
    for row in frappe.get_all('Employee', fields=['name', PREFIX, FIELD]):
        relative = mapping.get(row.get(PREFIX))
        if relative and not row.get(FIELD):
            check_directory(relative)
            frappe.db.set_value('Employee', row.name, FIELD, relative, update_modified=False)
    name = product_paths.CONFIG + '-custom_selection_directory_map'
    if frappe.db.exists('Custom Field', name):
        frappe.db.set_value('Custom Field', name, 'read_only', 1)
    script = Path(__file__).with_name('employee_product_directory.js').read_text(encoding='utf-8')
    name = 'MIWA Employee Product Directory'
    doc = frappe.get_doc('Client Script', name) if frappe.db.exists('Client Script', name) else frappe.new_doc('Client Script')
    doc.update(dict(name=name, dt='Employee', view='Form', enabled=1, script=script))
    doc.save()
    frappe.clear_cache(doctype='Employee')
    frappe.clear_cache(doctype=product_paths.CONFIG)



