"""Add optional research settings to existing channel master; no new channels.

Preview development does not execute this against ERP. Run only as part of a
separately accepted release. Existing values, permissions and costs stay intact.
Search templates are administered in ERP, never a frontend platform registry.
"""
import frappe
import json
from pathlib import Path

def setup(seed_path=None):
    if frappe.local.site != 'miwa-dev.localhost':
        raise RuntimeError('Restricted to ERP 8081')
    from frappe.custom.doctype.custom_field.custom_field import create_custom_fields
    existed = frappe.get_meta('MIWA Selection Channel').has_field('research_enabled')
    create_custom_fields({'MIWA Selection Channel': [
        dict(fieldname='research_enabled', label='市场调研启用', fieldtype='Check', default='0'),
        dict(fieldname='search_url_template', label='关键词搜索网址模板（{query}）', fieldtype='Data'),
    ]}, update=False)
    seeds = json.loads(Path(seed_path or Path(__file__).with_name('assessment-channel-seed.json')).read_text())
    changed = []
    for row in frappe.get_all('MIWA Selection Channel', filters={'enabled': 1}, fields=['name', 'channel_code', 'channel_group', 'search_url_template']):
        updates = {}
        if not existed and row.channel_group == '日本电商／热销排行榜':
            updates['research_enabled'] = 1
        if not row.search_url_template and row.channel_code in seeds:
            updates['search_url_template'] = seeds[row.channel_code]
        if updates:
            frappe.db.set_value('MIWA Selection Channel', row.name, updates)
            changed.append(row.name)
    # Existing templates, enabled flags, names, official URLs and permissions
    # remain untouched. TikTok retains its existing official/App entry.
    return {'fields': ['research_enabled', 'search_url_template'], 'updated': changed}
