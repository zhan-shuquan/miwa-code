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
