"""Run inside the isolated ERP only; preserve existing acceptance files."""
import os, pathlib, shutil, hashlib, json
import frappe
os.chdir('/home/frappe/frappe-bench/sites')
frappe.init(site='frontend', sites_path='/home/frappe/frappe-bench/sites')
frappe.connect()
assert frappe.db.sql('SELECT DATABASE()')[0][0] == 'restore_verify'
assert frappe.conf.db_host == '127.0.0.1'
frappe.set_user('Administrator')
try:
    # Only enable the reviewed cost rule on this network-isolated test site.
    rules = frappe.get_all('Server Script', filters={'disabled': 0}, fields=['name', 'script'])
    assert len(rules) == 1 and rules[0].name == 'AIONE-统一成本定价-TEST', 'Unexpected enabled server script'
    assert hashlib.sha256(rules[0].script.encode()).hexdigest() == 'de9b3f839877bf0528f99fbbc44236400d2de32e47b91a8351446c521239ccf1'
    config_path = pathlib.Path('/home/frappe/frappe-bench/sites/common_site_config.json')
    config = json.loads(config_path.read_text())
    assert config.get('db_host') == '127.0.0.1' and config.get('pause_scheduler') == 1
    config['server_script_enabled'] = True
    config_path.write_text(json.dumps(config))
    from miwa_ai import product_paths
    from miwa_ai.product_path_setup import install
    from miwa_ai.marker_intake import install as marker_install
    old = pathlib.Path('/tmp/aione-selection-acceptance')
    target = pathlib.Path('/home/frappe/frappe-bench/sites/aione-selection-acceptance')
    current = frappe.get_single(product_paths.CONFIG)
    assert current.root in (str(old), str(target)), 'Unexpected candidate file root'
    target.mkdir(exist_ok=True)
    for source in old.rglob('*') if old.exists() else []:
        assert not source.is_symlink(), 'Unexpected symlink'
        destination = target / source.relative_to(old)
        if source.is_dir():
            destination.mkdir(parents=True, exist_ok=True)
        elif destination.exists():
            assert hashlib.sha256(source.read_bytes()).digest() == hashlib.sha256(destination.read_bytes()).digest(), 'Existing file differs; nothing overwritten'
        else:
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, destination)
    assert (target / 'template.xlsx').is_file()
    install()
    marker_install()
    current = frappe.get_single(product_paths.CONFIG)
    current.root = str(target)
    current.windows_root = r'C:\AIONE-Candidate'
    current.enabled = current.auto_publish = current.scan_shortcuts = 0
    current.save(ignore_permissions=True)
    frappe.db.commit()
    frappe.clear_cache(doctype=product_paths.CONFIG)
    assert str(product_paths.windows_root()) == r'C:\AIONE-Candidate'
    assert product_paths.root() == str(target)
    print(json.dumps({'persistentFiles': True, 'scanning': False, 'publishing': False}))
finally:
    frappe.destroy()
