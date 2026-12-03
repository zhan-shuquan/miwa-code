"""Read-only adapter executed by the existing connector via Docker stdin.

No imports of generation/approval entrypoints; all database work is READ ONLY.
Never accepts a filename, URL, arbitrary method or employee-supplied permission.
"""
import os, sys, json, base64, hashlib
from datetime import datetime, timezone
import frappe

def personnel():
    from miwa_ai.employee_master import business_permissions, MEMBER_FIELD
    from miwa_ai.employee_auth import projection
    result = []
    for name in frappe.get_all('Employee', pluck='name'):
        doc = frappe.get_doc('Employee', name)
        grants = business_permissions(name) or {}
        if doc.status != 'Active' or not projection(doc)['loginEnabled']:
            continue
        member = doc.get(MEMBER_FIELD)
        if member and any(grants.get(k) for k in ('research','collect','manage')):
            result.append(dict(member=str(member), employee=name, manage=bool(grants.get('manage'))))
    return result

def allowed(item, employees):
    # Same ERP-derived manager / current-owner rule as the existing AIONE workspace.
    # No prefix, source selector or implicit ERP User creation.
    owner = item.get('custom_miwa_owner_employee') if item else None
    return [e['member'] for e in employees if e['manage'] or (item and owner == e['employee'])]

def product(code, employees):
    from miwa_ai.autodesign import library
    p = library.product(code)
    item = frappe.db.get_value('Item', {'item_code':code}, ['name','item_name','custom_miwa_owner_employee'], as_dict=True)
    rows = []
    for index, card in enumerate(p['cards']):
        a = card['selected']
        rows.append(dict(id=a.name, taskId=a.task, sha256=a.sha256,
            filename=card['filename'], imageType=card['image_type'], subtype=card.get('subtype') or '',
            order=index, revision=a.revision, current=bool(a.current), approved=bool(a.approved),
            reviewStatus=a.review_status, slot=card.get('slot')))
    owner_member = next((e['member'] for e in employees if item and e['employee']==item.get('custom_miwa_owner_employee')), None)
    return dict(itemCode=code, itemId=item.name if item else None, ownerMemberId=owner_member, name=item.item_name if item else '',
        allowedMembers=allowed(item, employees), status=(p.get('flow') or {}).get('status'),
        taskStatuses=sorted(set(t.status for t in p['tasks'])), assets=rows)

def run(request):
    if request.get('action') in ('catalogue_v2','scan_v2','image_v2'):
        return run_v2(request)
    from miwa_ai.autodesign import api, library
    action = request.get('action')
    if action not in ('snapshot', 'image'):
        raise ValueError('unsupported_read')
    employees = personnel()
    if action == 'snapshot':
        codes = set(frappe.get_all(api.TASK, filters=api.task_scope(), pluck='item_code'))
        if frappe.db.exists('DocType','MIWA Design Flow'):
            codes.update(frappe.get_all('MIWA Design Flow', pluck='item_code'))
        return dict(schemaVersion=1, capturedAt=datetime.now(timezone.utc).isoformat(),
            employees=[dict(memberId=e['member'],status='Active',loginEnabled=True,manage=e['manage'],businessPermissions={'manage':e['manage'],'collect':True}) for e in employees],
            products=[product(c, employees) for c in sorted(codes) if c])
    code, asset_id = request.get('itemCode'), request.get('assetId')
    p = product(code, employees)
    if request.get('memberId') not in p['allowedMembers']:
        raise PermissionError('not_found')
    selected = next((a for a in p['assets'] if a['id'] == asset_id), None)
    if not selected or selected['sha256'] != request.get('sha256'):
        raise ValueError('version_changed')
    data = api.raw(frappe.get_doc(api.ASSET, asset_id))
    if not data or len(data) > 20*1024*1024:
        raise ValueError('image_limit')
    from PIL import Image
    from io import BytesIO
    with Image.open(BytesIO(data)) as image:
        if image.width*image.height > 80000000:
            raise ValueError('image_limit')
        kind = image.format
        image.verify()
    mime = {'JPEG':'image/jpeg','PNG':'image/png','WEBP':'image/webp'}.get(kind)
    if not mime:
        raise ValueError('unsupported_image')
    return dict(base64=base64.b64encode(data).decode(), sha256=hashlib.sha256(data).hexdigest(), contentType=mime)

def catalogue_item(code, employees):
    item = frappe.db.get_value('Item', {'item_code':code}, ['name','item_name','custom_miwa_owner_employee','custom_miwa_selection_id','variant_of'], as_dict=True)
    if not item or item.variant_of:
        raise PermissionError('not_found')
    owner = next((e['member'] for e in employees if e['employee']==item.custom_miwa_owner_employee),None)
    selection=(item.custom_miwa_selection_id or '').removeprefix('selection:') or None
    return dict(itemCode=code,selectionId=selection,name=item.item_name or code,ownerMemberId=owner,allowedMembers=allowed(item,employees),status=None,taskStatuses=[],assets=[])

def scan_v2(code):
    from pathlib import Path
    from PIL import Image
    from io import BytesIO
    from miwa_ai import local_images, product_paths
    # Reuse ERP's binding, historical private handoff and manifest priorities.
    # Missing main is represented by readiness, not by dropping otherwise valid files.
    local = local_images.discover(product_paths.root(),code,metadata_only=False,allow_main_override=True)
    folder = Path(local['folder']).resolve(strict=True)
    binding = hashlib.sha256(str(folder).encode()).hexdigest()
    item_name = frappe.db.get_value('Item',{'item_code':code},'name')
    fields=['name','item_name']
    stem_field='custom_miwa_local_image_stem'
    if frappe.get_meta('Item').has_field(stem_field):fields.append(stem_field)
    variants=frappe.get_all('Item',filters={'variant_of':item_name,'disabled':0},fields=fields,order_by='name')
    skus=[dict(id=v.name,name=v.item_name or v.name) for v in variants]
    assets=[]
    for row in local['images']:
        path=local_images.image_path(local,row)
        before=path.stat()
        data=path.read_bytes()
        after=path.stat()
        sha=hashlib.sha256(data).hexdigest()
        if (before.st_size,before.st_mtime_ns)!=(after.st_size,after.st_mtime_ns) or sha!=row['sha256']:
            raise ValueError('version_changed')
        if not data or len(data)>20*1024*1024:raise ValueError('image_limit')
        with Image.open(BytesIO(data)) as picture:
            width,height=picture.size
            mime={'JPEG':'image/jpeg','PNG':'image/png','WEBP':'image/webp'}.get(picture.format)
            if not mime:raise ValueError('unsupported_image')
            if width*height>40000000:raise ValueError('image_limit')
            picture.verify()
        identity=hashlib.sha256((binding+'\0'+path.relative_to(folder).as_posix()).encode()).hexdigest()
        # Explicit ERP association or saved local image stem only. Never SKU list position.
        sku_ids=[v.name for v in variants if v.name==row.get('sku') or (v.get(stem_field) and v.get(stem_field).lower()==Path(row['name']).stem.lower())]
        # Only verified deliveries or explicit grouped input carry authoritative roles.
        # ERP's flat-directory fallback calls every unrecognized suffix "detail".
        declared=row['kind'] if local.get('autodesign_signature') or row.get('source') else None
        assets.append(dict(id=identity,filename=row['name'],sha256=sha,size=len(data),width=width,height=height,mime=mime,imageType=declared,skuIds=sku_ids))
    local_root=Path(product_paths.root()).resolve()
    is_local=folder.is_relative_to(local_root)
    display_folder=str(product_paths.windows_root().joinpath(*folder.relative_to(local_root).parts)) if is_local else str(folder)
    return dict(itemCode=code,bindingId=binding,folder=display_folder,location='local' if is_local else 'legacy',complete=True,checkedAt=datetime.now(timezone.utc).isoformat(),skus=skus,assets=assets)

def run_v2(request):
    employees=personnel()
    if request['action']=='catalogue_v2':
        codes=frappe.get_all('Item',filters={'variant_of':['in',['',None]],'disabled':0},pluck='item_code')
        products=[]
        for code in sorted(set(codes)):
            if not code:continue
            p=catalogue_item(code,employees)
            if p['allowedMembers']:products.append(p)
        return dict(schemaVersion=1,capturedAt=datetime.now(timezone.utc).isoformat(),products=products,employees=[dict(memberId=e['member'],status='Active',loginEnabled=True,businessPermissions={'manage':e['manage'],'collect':True}) for e in employees])
    code=request.get('itemCode')
    import re
    if not isinstance(code,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',code):raise ValueError('not_found')
    p=catalogue_item(code,employees)
    if request.get('memberId') not in p['allowedMembers']:raise PermissionError('not_found')
    if request['action']=='scan_v2':return scan_v2(code)
    if request['action']!='image_v2':raise ValueError('unsupported_read')
    return image_v2(code,request)

def image_v2(code,request):
    from pathlib import Path
    from PIL import Image
    from io import BytesIO
    from miwa_ai import local_images,product_paths
    local=local_images.discover(product_paths.root(),code,metadata_only=True,allow_main_override=True)
    folder=Path(local['folder']).resolve(strict=True)
    binding=hashlib.sha256(str(folder).encode()).hexdigest()
    for row in local['images']:
        path=local_images.image_path(local,row)
        identity=hashlib.sha256((binding+'\0'+path.relative_to(folder).as_posix()).encode()).hexdigest()
        if identity!=request.get('assetId'):continue
        before=path.stat()
        if before.st_size>20*1024*1024:raise ValueError('image_limit')
        with path.open('rb') as stream:data=stream.read(20*1024*1024+1)
        after=path.stat()
        sha=hashlib.sha256(data).hexdigest()
        if (before.st_size,before.st_mtime_ns)!=(after.st_size,after.st_mtime_ns) or sha!=request.get('sha256'):
            raise ValueError('version_changed')
        if not data or len(data)>20*1024*1024:raise ValueError('image_limit')
        with Image.open(BytesIO(data)) as picture:
            if picture.width*picture.height>40000000:raise ValueError('image_limit')
            mime={'JPEG':'image/jpeg','PNG':'image/png','WEBP':'image/webp'}.get(picture.format)
            if not mime:raise ValueError('unsupported_image')
            picture.verify()
        return dict(base64=base64.b64encode(data).decode(),sha256=sha,contentType=mime)
    raise ValueError('version_changed')

if __name__ == '__main__':
    os.chdir('/home/frappe/frappe-bench/sites')
    site = os.environ.get('MIWA_CONNECTOR_SITE')
    if site != 'miwa-dev.localhost':
        raise RuntimeError('ERP site must be explicitly selected')
    frappe.init(site=site, sites_path='/home/frappe/frappe-bench/sites'); frappe.connect()
    try:
        frappe.db.sql('START TRANSACTION READ ONLY')
        frappe.set_user('Administrator')  # Existing integration identity; never a browser identity.
        print(json.dumps({'ok':True, 'result':run(json.load(sys.stdin))}, ensure_ascii=False))
    except Exception as error:
        # Do not leak source paths/configuration or upstream exception details.
        known = {'not_found','version_changed','image_limit','unsupported_image','unsupported_read'}
        print(json.dumps({'ok':False, 'error':str(error) if str(error) in known else 'erp_read_failed'}))
    finally:
        frappe.db.rollback(); frappe.destroy()
