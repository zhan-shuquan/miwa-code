"""Formal AIONE Item intake. Existing reservation and native Item validation only."""
import base64
import hashlib
import json
import re
from pathlib import PurePosixPath
import frappe
from miwa_ai.employee_master import require_directory_access

FIELDS = ('item_code', 'item_name', 'item_group', 'brand', 'stock_uom',
    'custom_商品长标题中文', 'custom_主要材质1', 'custom_库存类型', 'custom_单个采购价',
    'custom_单个净重g', 'custom_套装数量', 'custom_国际物流方式', 'custom_中国包装方式',
    'custom_日本包装物', 'custom_日本发货尺寸', 'custom_中国国内运费', 'custom_实际售价',
    'custom_miwa_selection_notes', 'custom_miwa_auxiliary_info', 'custom_aione_coupon', 'custom_aione_coupon_mode', 'custom_aione_coupon_amount', 'custom_aione_points', 'custom_aione_ads', 'custom_aione_other')
COMPARE = ('custom_到日本仓成本', 'custom_运营后毛利润',
           'custom_目标毛利率达标售价', 'custom_运营后保本售价')

def attachment_filename(source):
    """ERP attachments use a leaf name; archive provenance stays in AIONE assets."""
    original = str(source or '')
    leaf = PurePosixPath(original.replace('\\', '/')).name
    leaf = re.sub(r'[\x00-\x1f\x7f<>:"|?*]', '_', leaf).strip(' .')
    if not leaf:
        leaf = 'attachment'
    suffix = PurePosixPath(leaf).suffix[:16]
    stem = leaf[:-len(suffix)] if suffix else leaf
    return hashlib.sha256(original.encode()).hexdigest()[:12] + '-' + stem[:100] + suffix

def install():
    frappe.only_for('System Manager')
    from frappe.custom.doctype.custom_field.custom_field import create_custom_fields
    fields = [('custom_miwa_supplier_product_id','供应商商品ID','Data'),
              ('custom_miwa_supplier_sku_id','供应商SKU ID','Data'),
              ('custom_miwa_supplier_sku_name','供应商原始SKU名称','Small Text'),
              ('custom_miwa_fixed_specifications','固定商品规格','Small Text'),
              ('custom_miwa_selection_notes','备注','Long Text'),
              ('custom_miwa_auxiliary_info','辅助信息','Long Text')]
    create_custom_fields({'Item':[dict(fieldname=k,label=label,fieldtype=t,
        read_only=0 if k in ('custom_miwa_selection_notes','custom_miwa_auxiliary_info') else 1,no_copy=1,insert_after='variant_based_on') for k,label,t in fields
        if not frappe.get_meta('Item').has_field(k)]})
    create_custom_fields({'MIWA Platform Store': [dict(
        fieldname='custom_selection_disabled', label='停用新选品', fieldtype='Check',
        default='0', insert_after='platform', description='不影响已有商品及历史选品')]
        if not frappe.get_meta('MIWA Platform Store').has_field('custom_selection_disabled') else []})
    frappe.db.commit()


def validate_specifications(data):
    axes = data.get('specificationAttributes') or []
    names = [a['attribute'] for a in axes if a.get('sales')]
    if len(set(a['attribute'] for a in axes)) != len(axes):
        raise ValueError('商品规格属性重复')
    for a in axes:
        if not frappe.db.exists('Item Attribute', {'name':a['attribute'],'disabled':0}):
            raise ValueError('ERP规格属性不存在或已停用')
    fixed = data.get('fixedSpecifications') or {}
    if any(not v or '?' in v or '\ufffd' in v for v in fixed.values()):
        raise ValueError('固定商品规格尚未核实')
    rows = [s for s in data.get('skus',[]) if s.get('selected') is not False]
    if not data.get('has_variants'):
        return [], fixed
    if not names or not rows or len(rows)>50:
        raise ValueError('请确认1至50条实际销售规格及销售属性')
    seen = set()
    for row in rows:
        values = row.get('attributeValues') or {}
        if not row.get('confirmed') or set(values) != set(names):
            raise ValueError('销售SKU及属性映射尚未确认')
        for value in [row.get('spec'), *values.values()]:
            if not value or '?' in value or '\ufffd' in value:
                raise ValueError('销售规格包含未修正名称，禁止正式建档')
        key = tuple((k,values[k].casefold()) for k in sorted(values))
        if key in seen:
            raise ValueError('实际销售规格组合重复')
        seen.add(key)
    supplier_ids = [s.get('supplierSkuId') for s in rows if s.get('supplierSkuId')]
    if len(set(supplier_ids)) != len(supplier_ids):
        raise ValueError('供应商SKU ID重复')
    # Draft correlation keys are not supplier IDs or formal ERP SKU numbers.
    row_keys = [s.get('code') or s.get('supplierSkuId') for s in rows]
    if any(not key for key in row_keys) or len(set(row_keys)) != len(rows):
        raise ValueError('SKU草稿行标识缺失或重复')
    return rows, fixed


def material_inputs(data, options):
    """Resolve explicit supplier material facts against existing ERP options only."""
    import re
    from miwa_ai.field_normalization import resolve, ALIASES
    result = dict(data)
    legacy = str(data.get('custom_主要材质1') or '').strip()
    auxiliary = str(data.get('custom_miwa_auxiliary_info') or '').strip()
    primary = re.findall(r'(?:^|[\n\r;；])\s*(?:主要材质|主要材料)\s*[:：\t]\s*([^\n\r;；]+)', auxiliary)
    general = re.findall(r'(?:^|[\n\r;；])\s*(?:材质|材料)\s*[:：\t]\s*([^\n\r;；]+)', auxiliary)
    manual = data.get('materialManual') is True or (data.get('materialManual') is not False and bool(legacy))
    candidates = ([legacy] if legacy else []) if manual else (primary or general or ([legacy] if legacy else []))
    resolved = []
    for fact in candidates:
        value, error = resolve(fact.strip(), options, ALIASES.get('主要材质'))
        if error:
            resolved.append(None)
        else:
            resolved.append(value)
    material = resolved[0] if resolved and all(v == resolved[0] for v in resolved) else None
    result['custom_主要材质1'] = material or ''
    # Preserve a legacy free-text value even when it is not a valid Select option.
    if legacy and legacy != result['custom_主要材质1'] and legacy not in auxiliary:
        result['custom_miwa_auxiliary_info'] = '\n\n'.join(filter(None, [auxiliary, '原主要材质：' + legacy]))
    return result


def receive(request):
    require_directory_access()
    payload = request['payload']
    if (payload.get('testOnly') is not False or payload.get('allowPublish') is not False
            or payload.get('allowPaidAI') is not False or payload.get('allowEmail') is not False):
        raise ValueError('正式建档必须禁止发布、生图及邮件')
    selection = str(payload['selectionId'])
    lock = 'aione-item:' + hashlib.sha256(selection.encode()).hexdigest()[:40]
    locked = False
    previous = frappe.flags.miwa_automation_internal
    try:
        locked = bool(frappe.db.sql('SELECT GET_LOCK(%s,15)', (lock,))[0][0])
        if not locked:
            raise ValueError('该选品正在建档，请稍后安全重试')
        reservation = frappe.db.get_value('MIWA Item Code Reservation',
            {'selection_id':selection}, ['item_code','member_id'], as_dict=True)
        data = payload['data']
        if not reservation or reservation.item_code != data.get('item_code'):
            raise ValueError('正式货号与ERP预留记录不一致')
        if not frappe.db.exists('Employee', {'custom_miwa_member_id':payload.get('owner') or reservation.member_id, 'status':'Active'}):
            raise ValueError('当前商品负责人未关联有效ERP员工')
        existing = frappe.db.get_value('Item', {'custom_miwa_selection_id':selection}, 'name')
        if existing:
            if existing != reservation.item_code:
                raise ValueError('选品关联商品与预留货号冲突')
            return result(frappe.get_doc('Item', existing), reused=True)
        if request.get('parameterConflict'):
            raise ValueError('ERP参数变化，请重新保存并确认后安全重试')
        if frappe.db.exists('Item', reservation.item_code):
            raise ValueError('该货号已存在但未关联此选品；停止自动覆盖，请管理员核对')
        from miwa_ai.selection_product_files import prepare as prepare_product_files
        prepare_product_files(payload)  # Preflight before new Item/SKU writes.
        sku_rows, fixed = validate_specifications(data)
        for key in ('item_name','item_group','stock_uom','custom_国际物流方式','custom_库存类型'):
            if not data.get(key):
                raise ValueError('正式建档缺少：' + key)
        assets = request.get('assets') or []
        if not assets:
            raise ValueError('缺少商品主图')
        if {a['id'] for a in assets} != {a['id'] for a in payload['assets']}:
            raise ValueError('商品图片清单不一致')
        decoded = []
        for asset in assets:
            content = base64.b64decode(asset['base64'], validate=True)
            expected = next(a for a in payload['assets'] if a['id'] == asset['id'])
            if hashlib.sha256(content).hexdigest() != expected['sha256']:
                raise ValueError('商品图片校验失败')
            decoded.append((asset, content))
        material_field = frappe.get_meta('Item').get_field('custom_主要材质1')
        data = material_inputs(data, (material_field.options or '').splitlines())
        doc = frappe.new_doc('Item')
        doc.update({key:data[key] for key in FIELDS if key in data})
        doc.custom_miwa_selection_id = selection
        from miwa_ai.selection_provenance import apply_origin
        apply_origin(doc, payload)
        doc.custom_采购链接url = data.get('sourceUrl') or ''
        doc.has_variants = int(bool(data.get('has_variants')))
        doc.variant_based_on = 'Item Attribute'
        doc.custom_miwa_fixed_specifications = '\n'.join(k + '：' + v for k,v in fixed.items())
        for axis in data.get('specificationAttributes',[]):
            if axis.get('sales') and doc.has_variants:
                doc.append('attributes', {'attribute':axis['attribute']})
        # Existing hook flag prevents intake from waking publishing/design tasks.
        frappe.flags.miwa_automation_internal = True
        rule = frappe.get_doc('Server Script', 'AIONE-统一成本定价-TEST')
        if rule.disabled or hashlib.sha256(rule.script.encode()).hexdigest() != payload['pricing']['ruleVersion']:
            raise ValueError('ERP成本规则版本已变化，请重新核算确认')
        rule.execute_doc(doc)
        if str(doc.get('custom_aione_status') or '').startswith('待核算'):
            raise ValueError(doc.custom_aione_status)
        for key in COMPARE:
            if doc.get(key) != payload['pricing']['results'].get(key):
                raise ValueError('ERP重算与已确认成本不一致：' + key)
        doc.insert()  # Native required fields, links, numbering guard and cost hooks apply.
        from frappe.utils.file_manager import save_file
        for index, (asset, content) in enumerate(decoded):
            file = save_file(attachment_filename(asset['filename']), content, 'Item', doc.name, is_private=1)
            if index == 0:
                doc.db_set('image', file.file_url, update_modified=False)
        if sku_rows:
            from miwa_ai.quick_variants import create
            from erpnext.controllers.item_variant import get_variant
            combinations = [r['attributeValues'] for r in sku_rows]
            values = {name:list(dict.fromkeys(r[name] for r in combinations)) for name in combinations[0]}
            create(doc.name, values, str(doc.modified), 0, combinations=combinations)
            for row in sku_rows:
                name = get_variant(doc.name, row['attributeValues'])
                if not name:
                    raise ValueError('ERP未返回已确认SKU组合')
                child = frappe.get_doc('Item',name)
                # Native variant copy settings omit some MIWA cost inputs. Inherit
                # explicit parent inputs first, then apply confirmed per-SKU deltas.
                for field in FIELDS:
                    if field not in ('item_code', 'item_name') and field in data:
                        child.set(field, data[field])
                child.item_name = doc.item_name
                child.custom_采购链接url = doc.custom_采购链接url
                child.custom_miwa_selection_id = None
                child.custom_miwa_supplier_product_id = row.get('supplierProductId')
                child.custom_miwa_supplier_sku_id = row.get('supplierSkuId') or None
                child.custom_miwa_supplier_sku_name = row.get('originalName')
                child.custom_miwa_fixed_specifications = doc.custom_miwa_fixed_specifications
                for source,target in [('cost','custom_单个采购价'),('weight','custom_单个净重g'),('quantity','custom_套装数量'),('price','custom_sku独立售价jpy')]:
                    if row.get(source) is not None and row[source] != '':
                        child.set(target,float(row[source]))
                child.save()
                if str(child.get('custom_aione_status') or '').startswith('待核算'):
                    raise ValueError('SKU成本资料未完整：' + child.name + '；' + child.custom_aione_status)
        for source in data.get('skuSourceFiles',[]):
            raw = base64.b64decode(source['base64'],validate=True)
            if hashlib.sha256(raw).hexdigest() != source['sha256']:
                raise ValueError('供应商原始文件校验失败')
            save_file(attachment_filename(source['filename']),raw,'Item',doc.name,is_private=1)
        manifest = {'selectionId':selection,'fixedSpecifications':fixed,'skus':sku_rows}
        save_file('aione-confirmed-specifications.json',json.dumps(manifest,ensure_ascii=False).encode(),
                  'Item',doc.name,is_private=1)
        # Store original selector/owner in the native audit timeline, not another employee table.
        doc.add_comment('Info', text='AIONE选品 ' + str(payload.get('selectionNo') or selection)
            + '；原始选品人会员号：' + str(payload['selector'])
            + '；建档时负责人会员号：' + str(payload.get('owner') or '待分配'))
        frappe.db.commit()
        return result(frappe.get_doc('Item', doc.name), reused=False)
    except Exception:
        frappe.db.rollback()
        raise
    finally:
        frappe.flags.miwa_automation_internal = previous
        if locked:
            frappe.db.sql('SELECT RELEASE_LOCK(%s)', (lock,))


def result(doc, reused):
    from miwa_ai.selection_provenance import origin
    skus = frappe.get_all('Item',filters={'variant_of':doc.name},fields=['name','custom_miwa_supplier_sku_id'],order_by='name')
    for sku in skus:
        child = frappe.get_doc('Item', sku['name'])
        from miwa_ai.sku_identity import display_values, ZH, JA
        generated = display_values(child)
        sku.update(specNameZh=child.get(ZH) or generated[0], specNameJa=child.get(JA) or generated[1], imageStem=child.get('custom_miwa_local_image_stem'))
        sku['attributeValues'] = {a.attribute:a.attribute_value for a in child.attributes}
    return {'stage':'item_created', 'itemCode':doc.item_code, 'itemName':doc.item_name,
        'skus':skus, 'skuCount':len(skus) if doc.has_variants else 1,
        'selectionId':doc.custom_miwa_selection_id, 'reused':reused,
        'origin':origin(doc),
        'erpModified':str(doc.modified), 'message':'ERP原生商品档案已核实',
        'published':False, 'paidAI':False, 'emailSent':False}
