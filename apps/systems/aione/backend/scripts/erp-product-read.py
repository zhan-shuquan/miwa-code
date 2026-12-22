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


def stamp(value):
    if not value: return None
    from zoneinfo import ZoneInfo
    from frappe.utils import get_system_timezone
    if isinstance(value,str): value=datetime.fromisoformat(value)
    if value.tzinfo is None: value=value.replace(tzinfo=ZoneInfo(get_system_timezone()))
    return value.astimezone(timezone.utc).isoformat()

def optional_fields(doctype, names):
    meta=frappe.get_meta(doctype)
    return [f for f in names if f in ('name','creation','modified') or meta.has_field(f)]

def inventory(item):
    rows=frappe.get_all('Bin',filters={'item_code':item['item_code']},fields=['actual_qty','stock_uom'])
    if not rows or not item.get('stock_uom') or any(r.stock_uom!=item['stock_uom'] for r in rows): return None
    return dict(quantity=sum(float(r.actual_qty) for r in rows),unit=item['stock_uom'],source='ERP Bin.actual_qty')

def money(value):
    return float(value) if value is not None else None

def design_responsibility(code, permitted):
    # Frappe native assignment on the exact current Design Task, not Flow.actor/owner.
    unknown=dict(state='unknown',reason='缺少明确素材任务分配记录')
    if not frappe.db.exists('DocType','MIWA Design Flow'):return unknown
    flows=frappe.get_all('MIWA Design Flow',filters={'item_code':code},fields=['task'])
    tasks=set(r.task for r in flows if r.task)
    if len(tasks)>1:return dict(state='conflict',reason='存在多个制作任务，当前责任待核实')
    if not tasks:return unknown
    task=next(iter(tasks))
    people=set(frappe.get_all('ToDo',filters={'reference_type':'MIWA Design Task','reference_name':task,'status':'Open'},pluck='allocated_to'))
    if not people:return dict(state='unassigned',reason='当前素材任务没有有效原生分配')
    from miwa_ai.employee_master import MEMBER_FIELD
    members=set()
    for user in people:
        matches=frappe.get_all('Employee',filters={'user_id':user},fields=[MEMBER_FIELD])
        if len(matches)!=1 or not matches[0].get(MEMBER_FIELD):return unknown
        members.add(str(matches[0][MEMBER_FIELD]))
    if len(members)!=1:return dict(state='conflict',reason='当前任务有多位受派人员，未确定单一责任人')
    return dict(state='verified',memberId=next(iter(members)),source='design-task',reference=task,visibleTo=permitted)

def channels(item_names):
    if not frappe.db.exists('DocType','MIWA Platform Product'):return []
    rows=frappe.get_all('MIWA Platform Product',filters={'item':['in',item_names]},fields=['name','store','sync_status','remote_product_id','product_url','publish_state','last_synced_at'],order_by='name')
    grouped={}
    for r in rows:
        store=frappe.db.get_value('MIWA Platform Store',r.store,['name','platform','store_name'],as_dict=True)
        if not store:continue
        try: state=json.loads(r.publish_state or '{}')
        except (ValueError,TypeError):state={}
        # Same pure evidence predicate as ERP automation_events.verified; do not import writers.
        verified=bool(r.sync_status=='Succeeded' and state.get('item_verified') is True and state.get('inventory_verified') is True and state.get('url') and state.get('plan') and r.last_synced_at)
        key=(store.platform,store.name)
        mappings=[]
        if frappe.db.exists('DocType','MIWA Platform SKU'):
            for sku in frappe.get_all('MIWA Platform SKU',filters={'platform_product':r.name},fields=['name','item','remote_sku_id','merchant_sku','sync_status','last_synced_at'],order_by='name'):
                code=frappe.db.get_value('Item',sku.item,'item_code') if sku.item in item_names else None
                if code:mappings.append(dict(id=sku.name,itemCode=code,externalSku=sku.remote_sku_id or None,sellerSku=sku.merchant_sku or None,verified=bool(verified and sku.sync_status=='Succeeded' and sku.last_synced_at),verifiedAt=stamp(sku.last_synced_at) if sku.sync_status=='Succeeded' else None))
        entry=dict(id=r.name,platform=store.platform,storeId=store.name,storeName=store.store_name,
          publication='verified' if verified else 'failed' if r.sync_status in ('Failed','Conflict') else 'pending' if r.sync_status in ('Pending','Running') else 'unknown',
          saleState='unknown',saleVerifiedAt=None,saleSource=None,verifiedAt=stamp(r.last_synced_at) if verified else None,
          externalId=r.remote_product_id or None,url=None,prices=[],skuMappings=mappings,
          operationsResponsibility=dict(state='unknown',reason='现有店铺主数据没有已核实的运营责任字段'),
          listingResponsibility=dict(state='unknown',reason='现有发布关系没有明确上架任务责任记录'))
        # Publication prices are not current sale prices. Keep them labelled separately in future consumers.
        if verified and r.product_url==state.get('url') and str(r.product_url).startswith('https://'):
            entry['url']=r.product_url
        if key in grouped:
            # Multiple records for the same product/store are ambiguous, never count as two stores.
            entry.update(publication='unknown',verifiedAt=None,externalId=None,url=None,skuMappings=[])
            entry['id']=min(entry['id'],grouped[key]['id'])
        grouped[key]=entry
    return list(grouped.values())

def representative(code):
    from pathlib import Path
    from miwa_ai import local_images, product_paths
    try:
        local=local_images.discover(product_paths.root(),code,metadata_only=True,allow_main_override=True)
        candidates=[r for r in local['images'] if r.get('kind')=='gallery']
        if not candidates:return []
        row=candidates[0]
        path=local_images.image_path(local,row)
        folder=Path(local['folder']).resolve(strict=True)
        binding=hashlib.sha256(str(folder).encode()).hexdigest()
        identity=hashlib.sha256((binding+'\0'+path.relative_to(folder).as_posix()).encode()).hexdigest()
        before=path.stat()
        if before.st_size>20*1024*1024:return []
        with path.open('rb') as stream:data=stream.read(20*1024*1024+1)
        after=path.stat()
        if (before.st_size,before.st_mtime_ns)!=(after.st_size,after.st_mtime_ns):return []
        return [dict(id=identity,taskId='',filename=row['name'],imageType='gallery',subtype='',reviewStatus='ERP代表图',
          sha256=hashlib.sha256(data).hexdigest(),order=0,approved=False,current=True,revision=0)]
    except (ValueError,OSError,RuntimeError):return []

def snapshot(employees):
    fields=optional_fields('Item',['name','item_code','item_name','variant_of','has_variants','disabled','item_group','brand','stock_uom','creation','custom_miwa_selection_id','custom_miwa_selection_no','custom_miwa_owner_employee','custom_单个采购价','custom_主要材质1'])
    rows=frappe.get_all('Item',fields=fields,order_by='item_code',limit_page_length=0)
    products=[]
    for item in rows:
        if item.get('variant_of') or item.get('disabled'):continue
        permitted=allowed(item,employees)
        if not permitted:continue
        variants=[v for v in rows if v.get('variant_of')==item['name'] and not v.get('disabled')]
        sku_rows=variants if item.get('has_variants') else [item]
        skus=[]
        for v in sku_rows:
            attrs=frappe.get_all('Item Variant Attribute',filters={'parent':v['name'],'parenttype':'Item'},fields=['attribute','attribute_value'],order_by='idx')
            skus.append(dict(itemCode=v.item_code,parentItemCode=item.item_code,name=v.item_name,
              attributes=[dict(name=a.attribute,value=a.attribute_value) for a in attrs],
              purchasePriceCny=money(v.get('custom_单个采购价')),stock=inventory(v)))
        costs=[s['purchasePriceCny'] for s in skus]
        purchase=costs[0] if costs and all(v is not None and v==costs[0] for v in costs) else None
        stocks=[s['stock'] for s in skus]
        total=(dict(quantity=sum(s['quantity'] for s in stocks),unit=stocks[0]['unit'],source='ERP Bin.actual_qty')
          if stocks and all(s and s['unit']==stocks[0]['unit'] for s in stocks) else None)
        from miwa_ai.employee_master import MEMBER_FIELD
        owner=frappe.db.get_value('Employee',item.get('custom_miwa_owner_employee'),MEMBER_FIELD) if item.get('custom_miwa_owner_employee') else None
        owner=str(owner) if owner else None
        selection=(item.get('custom_miwa_selection_id') or '').removeprefix('selection:') or None
        import re
        if selection and not re.fullmatch(r'[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}',selection):selection=None
        products.append(dict(itemId=item.name,itemCode=item.item_code,name=item.item_name or item.item_code,
          category=item.get('item_group'),brand=item.get('brand'),unit=item.get('stock_uom'),material=item.get('custom_主要材质1'),
          createdAt=stamp(item.creation),selectionId=selection,selectionNumber=item.get('custom_miwa_selection_no'),
          ownerMemberId=owner,allowedMembers=permitted,responsibilities=dict(images=design_responsibility(item.item_code,permitted),video=dict(state='unknown',reason='未接入明确视频任务责任记录')),status=(frappe.db.get_value('MIWA Design Flow',{'item_code':item.item_code},'status') if frappe.db.exists('DocType','MIWA Design Flow') else None),taskStatuses=[],skus=skus,
          purchasePriceCny=purchase,stock=total,channels=channels([item.name]+[v.name for v in variants]),assets=representative(item.item_code)))
    return dict(schemaVersion=1,capturedAt=datetime.now(timezone.utc).isoformat(),products=products)

def scan_product_images(code):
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
    if not variants:
        variants=frappe.get_all('Item',filters={'name':item_name,'disabled':0},fields=fields,limit=1)
    skus=[dict(id=v.name,name=v.item_name or v.name) for v in variants]
    assets=[]
    for row in local['images']:
        path=local_images.image_path(local,row)
        before=path.stat()
        if before.st_size>20*1024*1024:raise ValueError("image_limit")
        with path.open("rb") as stream:data=stream.read(20*1024*1024+1)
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


def run(request):
    action=request.get('action')
    if action not in ('snapshot','image','scan'):raise ValueError('unsupported_read')
    employees=personnel()
    if action=='snapshot':return snapshot(employees)
    code=request.get('itemCode')
    if not isinstance(code,str) or len(code)>100:raise ValueError('not_found')
    item=frappe.db.get_value('Item',{'item_code':code},['name','variant_of','disabled','custom_miwa_owner_employee'],as_dict=True)
    if not item or item.variant_of or item.disabled or request.get('memberId') not in allowed(item,employees):raise PermissionError('not_found')
    if action=='scan':return scan_product_images(code)
    return image(code,request)

def image(code,request):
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
