"""AIONE bridge to ERP's existing AutoDesign and Rakuten listing programs.

Executed by the connector through Docker stdin, like the other bridges. It only calls
the entry points ERP's own pages use: ERP keeps the rules, templates, paid-call limits,
permissions, preflight, idempotence and read-back. No generation or Rakuten request is
implemented here, and nothing starts without a command from a named AIONE employee.
"""
import base64, contextlib, hashlib, json, os, sys

COPY_KEYS = ('title', 'catch_copy', 'pc_description', 'mobile_description', 'sales_description')
START = ('待补充资料', '等待检查', '待启动', '资料读取异常')
READY = ('验证通过待授权', '准备就绪')


def parent(code):
    import frappe
    name = frappe.db.get_value('Item', {'item_code': code, 'variant_of': ['is', 'not set']}, 'name')
    if not name:
        raise ValueError('ERP没有此货号的正式商品，请先完成建档')
    return frappe.get_doc('Item', name)


def children(item):
    import frappe
    if not item.has_variants:
        return [item]
    names = frappe.get_all('Item', filters={'variant_of': item.name, 'disabled': 0}, pluck='name', order_by='name', limit_page_length=401)
    return [frappe.get_doc('Item', n) for n in names]


def label_for(child):
    """Existing ERP Japanese specification name, never translated or guessed here."""
    from miwa_ai.sku_identity import display_values, JA
    return child.get(JA) or display_values(child)[1] or ''


def listing_view(code, item, handoff):
    import frappe
    from miwa_ai import automation, automation_events
    from miwa_ai.autodesign import adopt_publish
    task = automation.existing_first_task(code)
    out = dict(autoPublish=bool(handoff.get('auto_publish')), store=handoff.get('default_store'),
               storeLabel=handoff.get('default_store_label'), task=None, status=None, url=None)
    intent = adopt_publish.intent(code)
    out['confirmed'] = bool(intent and handoff.get('ready'))
    out['publishAuthorized'] = bool(intent and intent.get('publish', True))
    if not task:
        return out
    doc = frappe.get_doc(automation.TASK, task.name)
    context = json.loads(doc.context_json or '{}')
    store = automation.saved_first_store(doc)
    out.update(task=doc.name, status=doc.status, message=doc.message or '', missing=doc.missing or '',
               modified=str(doc.modified), store=store, held=bool(context.get('publication_reconciliation_hold')),
               adoption=bool(context.get('autodesign_handoff')))
    product = frappe.db.get_value('MIWA Platform Product', {'item': item.name, 'store': store},
        ['name', 'sync_status', 'product_url', 'publish_state', 'validation_errors', 'last_synced_at', 'last_validated_at'], as_dict=True)
    plan = {}
    if product:
        state = json.loads(product.publish_state or '{}')
        plan = state.get('plan') or {}
        verified = product.sync_status == 'Succeeded' and automation_events.verified(state)
        out.update(platformStatus=product.sync_status, validation=product.validation_errors or '',
                   validatedAt=str(product.last_validated_at or ''), syncedAt=str(product.last_synced_at or ''),
                   itemVerified=bool(state.get('item_verified')), inventoryVerified=bool(state.get('inventory_verified')),
                   verified=verified, url=product.product_url if verified else None,
                   uploaded=len(state.get('uploaded') or []), uploadTotal=len(plan.get('images') or []))
    if not plan and context.get('adopt_publish_token'):
        plan = frappe.cache.get_value('miwa_publish_plan:' + context['adopt_publish_token']) or {}
    if plan:
        payload = plan.get('payload') or {}
        out['plan'] = dict(title=payload.get('title'), genreId=payload.get('genreId'), images=len(plan.get('images') or []),
            quantity=plan.get('quantity'), warnings=plan.get('warnings') or [], storeCategory=(plan.get('store_category') or {}).get('name') if isinstance(plan.get('store_category'), dict) else None,
            pcHtml=(payload.get('productDescription') or {}).get('pc'), mobileHtml=(payload.get('productDescription') or {}).get('sp'),
            salesHtml=payload.get('salesDescription'),
            variants=[dict(id=k, number=v.get('merchantDefinedSkuId'), price=v.get('standardPrice'), selectors=v.get('selectorValues') or {},
                           shipping=(v.get('shipping') or {}).get('shippingMethodGroup')) for k, v in (payload.get('variants') or {}).items()])
    return out


def planned_skus(code, kids):
    """Slot -> (variant, Japanese option name) from ERP's own design plan. Picture numbers do
    not follow variant numbers, so the plan's SKU code is the only valid link."""
    import frappe
    from miwa_ai.autodesign import flow
    owners = {}
    for child in kids:
        for key in (child.name, str(child.get('custom_miwa_supplier_sku_id') or '')):
            if key:
                owners.setdefault(key, set()).add(child.name)
    out = {}
    for row in json.loads(frappe.db.get_value(flow.DT, code, 'plan') or '{}').get('images') or []:
        found = owners.get(str(row.get('sku_code') or ''), set())
        if row.get('shot') == 'sku' and len(found) == 1:
            out[row['slot']] = (next(iter(found)), [t.strip() for t in str(row.get('copy') or '').splitlines() if t.strip()])
    # The picture may repeat the product name on every option; only the differing line is the option.
    shared = set.intersection(*(set(v[1]) for v in out.values())) if len(out) > 1 else set()
    return {k: (name, ' '.join([t for t in lines if t not in shared] or lines)) for k, (name, lines) in out.items()}


def project(code):
    import frappe
    from miwa_ai.automation import COPY
    from miwa_ai.autodesign import library
    from miwa_ai.autodesign.startup import blockers
    from miwa_ai.navigation import GENRE, TABLE
    item = parent(code)
    p = library._product(code)
    flow = p.get('flow') or None
    kids = children(item)
    planned = planned_skus(code, kids) if flow else {}
    labels = dict(planned.values())
    skus = [dict(name=c.name, label=label_for(c) or labels.get(c.name, ''), price=float(c.get('custom_sku独立售价jpy') or item.get('custom_实际售价') or 0),
                 modified=str(c.modified), supplierSku=c.get('custom_miwa_supplier_sku_id') or '',
                 size=c.get('custom_日本发货尺寸') or item.get('custom_日本发货尺寸') or '',
                 attributes={a.attribute: a.attribute_value for a in c.attributes}) for c in kids]
    cards = []
    for c in p['cards']:
        a = c['selected']
        cards.append(dict(slot=c['slot'], type=c['image_type'], subtype=c.get('subtype') or '', topic=c.get('topic') or '', filename=c['filename'],
            asset=a.name, sha256=a.sha256, review=a.review_status, approved=bool(a.approved), current=bool(a.current), manual=bool(a.manual_version),
            sku=a.get('sku') or (planned.get(c['slot']) or (None,))[0], versions=[dict(asset=v.name, sha256=v.sha256, at=str(v.creation)) for v in c['versions'][:8]]))
    design = None
    if flow:
        design = dict(status=flow['status'], message=flow.get('message') or '', missing=flow.get('missing') or [], warnings=flow.get('warnings') or [],
            planned=flow.get('planned') or 0, materials=flow.get('materials'), supplement=flow.get('supplement') or '',
            images=[dict(slot=r['slot'], shot=r['shot'], state=r['state'], reason=r.get('reason') or '') for r in flow.get('image_status') or []])
    absent = []
    if not flow:
        if not item.get('custom_miwa_source_folder'):
            absent.append('ERP没有登记商品资料文件夹')
        if any(not k['supplierSku'] for k in skus):
            absent.append('部分规格没有供应商SKU编号')
    return dict(materialsAbsent=absent, itemCode=code, itemName=item.item_name, group=item.item_group or '', hasVariants=bool(item.has_variants), modified=str(item.modified),
        sourceUrl=item.get('custom_采购链接url') or '', folder=item.get('custom_miwa_source_folder') or '',
        design=design, designReady=blockers(), cards=cards, pending=p['pending'],
        failures=[dict(slot=f.get('slot'), message=f.get('message') or '') for f in p['failures']][:20], detailTypes=p['detail_standard_types'],
        handoff=dict(status=p['handoff'].get('transfer_status'), error=p['handoff'].get('transfer_error') or '', ready=bool(p['handoff'].get('ready'))),
        copy={k: item.get(COPY[k]) or '' for k in COPY_KEYS}, genre=str(item.get(GENRE) or ''),
        attributes=[dict(name=r.attribute_name, value=r.get('attribute_value') or r.get('value') or '', sku=r.get('sku') or '') for r in item.get(TABLE) or []],
        skus=skus, price=float(item.get('custom_实际售价') or 0), listing=listing_view(code, item, p['handoff']))


# --- commands -------------------------------------------------------------

def design_start(code, payload, token):
    import frappe
    from miwa_ai.autodesign import flow
    from miwa_ai.autodesign.startup import blockers
    reasons = blockers()
    if reasons:
        raise ValueError('；'.join(reasons))
    current = flow.state(code)
    status = current and current['status']
    supplement = payload.get('supplement')
    if status in READY:
        result = flow.start_ready(code)
    elif status is None or status in START:
        result = flow.submit(code, supplement=supplement)
    elif status == '已暂停':
        result = flow.continue_paused(code, token)
    elif status == '制作异常':
        result = flow.resume(code, request_token=token)
    elif status in flow.ACTIVE:
        return dict(message='AI美工正在后台制作', status=status)
    else:
        return dict(message='此商品已有整套成品；请逐张重做，或确认成果', status=status)
    result = result or {}
    after = flow.state(code) or {}
    if after.get('status') in ('资料读取异常', '待补充资料', '待启动'):
        raise ValueError('；'.join(after.get('missing') or []) or after.get('message') or 'AI美工未能启动')
    return dict(message=result.get('message') or 'AI美工已在后台开始', status=after.get('status'))


def design_pause(code, payload, token):
    from miwa_ai.autodesign import flow
    return dict(message='已暂停后续制作', status=flow.pause(code)['status'])


def design_remake(code, payload, token):
    from miwa_ai.autodesign import flow
    result = flow.resume(code, request_token=token, slot=str(payload['slot']), regenerate=1)
    return dict(message='此图片已受理，请勿重复提交' if result.get('reused') else '已安排重做此图片', status=result.get('status'))


def find_card(code, asset):
    from miwa_ai.autodesign import library
    card = next((c for c in library._product(code)['cards'] if c['selected'].name == asset), None)
    if not card:
        raise ValueError('图片已有新版本，请刷新后重试')
    return card


def attach(task, token, content):
    """The command id names the private File, so a repeated delivery finds the first one."""
    import frappe
    from miwa_ai.autodesign import api
    filename = 'aione-' + token + '.jpg'
    existing = frappe.db.get_value('File', {'file_name': filename, 'attached_to_doctype': api.TASK, 'attached_to_name': task}, 'file_url')
    if existing:
        return existing
    return frappe.get_doc(dict(doctype='File', file_name=filename, content=api.image_bytes(content), is_private=1,
        attached_to_doctype=api.TASK, attached_to_name=task)).insert().file_url


def single_sku_image(code, item, task, url, label):
    """ERP's manual entry links a SKU picture to a variant; a product without variants
    is linked through its supplier SKU, the identity ERP's own handoff checks."""
    import frappe
    from miwa_ai.autodesign import api, library, manual, standards
    supplier = str(item.get('custom_miwa_supplier_sku_id') or '') or manifest_sku(code)
    with frappe.cache.lock('miwa-flow:' + code, timeout=60, blocking_timeout=5):
        doc = api.access(task)
        api.editable(doc)
        product = library._product(code)
        if any(c['image_type'] == 'sku' for c in product['cards']):
            raise ValueError('此规格已有图片，请使用上传替换')
        slot = standards.addition_slot('sku', manual.used_slots(product), content_count=0)
        file = frappe.get_doc('File', {'file_url': url, 'attached_to_doctype': api.TASK, 'attached_to_name': task})
        meta = dict(output_slot=slot, image_type='sku', subtype='', topic=label, manual_version=True, manual_addition=True,
                    upload_file=file.name, sku_code=supplier, detail_standard='MIWA-DETAIL-001')
        asset = frappe.get_doc(dict(doctype=api.ASSET, task=task, label=code + '_' + slot + '.jpg', asset_role='output', kind='sku', file_url=url,
            sha256=api.sha(file.get_content(encodings=[])), revision=doc.revision, approved=0, review_status='待审核',
            output_metadata=json.dumps(meta, ensure_ascii=False))).insert()
        doc.status = 'Review'
        doc.save()
        frappe.db.commit()
    return dict(name=asset.name)


def manifest_sku(code):
    from miwa_ai.autodesign import intake
    rows = ((intake.inspect(code).get('materials') or {}).get('skus')) or []
    if len(rows) != 1:
        raise ValueError('商品资料中没有唯一的供应商SKU，无法关联规格图片')
    return str(rows[0].get('supplier_sku_code') or rows[0]['sku_code'])


def add_image(code, payload, token, content):
    from miwa_ai.autodesign import api, library, manual, versions
    checked = api.image_bytes(content)
    item = parent(code)
    if payload.get('replaces'):
        card = find_card(code, payload['replaces'])
        if card['selected'].sha256 == api.sha(checked):
            return dict(message='图片内容相同，无需替换', asset=card['selected'].name)
        url = attach(card['selected'].task, token, content)
        result = versions.replace(card['selected'].name, url)
        return dict(message='已替换，等待确认', asset=result['name'])
    library.prepare(code)
    task = manual.prepare(code)['task']
    url = attach(task, token, content)
    kind = payload['imageType']
    label = str(payload.get('label') or '')
    if kind == 'sku' and not item.has_variants:
        result = single_sku_image(code, item, task, url, label)
    else:
        result = manual.add(task, url, image_type=kind, subtype=payload.get('subtype') or ('其他／暂不确定' if kind == 'detail' else ''),
                            topic=label, sku=payload.get('sku') or None)
    return dict(message='图片已接收，等待确认', asset=result['name'])


def image_upload(code, payload, token):
    return add_image(code, payload, token, base64.b64decode(payload['base64'], validate=True))


def finished(code):
    """ERP's own reader for the product's 成品图 folder (the Google Drive product directory)."""
    from miwa_ai.local_images import discover
    from miwa_ai.product_paths import root
    return discover(root(), code, prefer_local=True, allow_main_override=True)


def folder_list(code, payload, token):
    found = finished(code)
    return dict(message='找到 %s 张成品图片' % len(found['images']), folder=found['folder'],
        files=[dict(name=r['name'], kind=r['kind'], sha256=r['sha256'], width=r['width'], height=r['height']) for r in found['images']])


def folder_import(code, payload, token):
    from miwa_ai.local_images import image_path
    from miwa_ai.autodesign import api, library
    found = finished(code)
    rows = {r['name']: r for r in found['images']}
    done = 0
    for n, wanted in enumerate(payload['files']):
        row = rows.get(wanted['name'])
        if not row or row['sha256'] != wanted['sha256']:
            raise ValueError('文件夹中的图片已变化，请重新读取：' + wanted['name'])
        content = image_path(found, row).read_bytes()
        if any(c['selected'].sha256 == api.sha(api.image_bytes(content)) for c in library._product(code)['cards']):
            continue
        add_image(code, dict(wanted), token + '-' + str(n), content)
        done += 1
    return dict(message='已接收 %s 张图片，等待确认' % done, imported=done)


def image_review(code, payload, token):
    from miwa_ai.autodesign import versions
    find_card(code, payload['asset'])
    return dict(message='已记录：' + versions.review(payload['asset'], payload['status'])['status'])


def image_restore(code, payload, token):
    from miwa_ai.autodesign import versions
    find_card(code, payload['asset'])
    return dict(message='已恢复历史版本，等待确认', asset=versions.restore(payload['asset'], payload['previous'])['name'])


def manual_flow(code, item, cards):
    """A set made only by people has no AutoDesign plan. Record the plan the shared adoption
    program needs: which picture shows which real SKU, with its Japanese option name."""
    import frappe
    from miwa_ai.autodesign import flow, intake, language
    if frappe.db.exists(flow.DT, code):
        return
    manifest = intake.inspect(code).get('materials') or {}
    rows = []
    for c in cards:
        a = c['selected']
        kind = c['image_type']
        if kind != 'sku':
            rows.append(dict(slot=c['slot'], shot='white' if kind == 'white' else kind, copy='', sources=[]))
            continue
        child = frappe.get_doc('Item', a.sku) if a.get('sku') else item
        supplier = str(child.get('custom_miwa_supplier_sku_id') or json.loads(a.get('output_metadata') or '{}').get('sku_code') or '')
        match = [r for r in manifest.get('skus', []) if str(r['sku_code']) in (child.name, supplier) or (supplier and str(r.get('supplier_sku_code') or '') == supplier)]
        if len(match) != 1:
            raise ValueError('SKU图无法唯一对应商品资料中的规格：' + c['filename'])
        label = (c.get('topic') or label_for(child)).strip()
        try:
            language.validate(label)
        except ValueError as error:
            raise ValueError('请为 ' + c['filename'] + ' 填写日文规格名：' + str(error))
        rows.append(dict(slot=c['slot'], shot='sku', copy=label, sku_code=str(match[0]['sku_code']), sources=[]))
    frappe.get_doc(dict(doctype=flow.DT, item_code=code, actor=frappe.session.user, status='待审核', task=cards[0]['selected'].task,
        started_at=frappe.utils.now_datetime(), message='人工美工成品，由AIONE提交确认',
        plan=json.dumps(dict(images=rows, manual_only=True), ensure_ascii=False))).insert()
    frappe.db.commit()


@contextlib.contextmanager
def preparation_only():
    """Confirming pictures must not publish. ERP's documented behaviour for adoption while
    its publish switch is off is exactly that: prepare copy, genre, attributes and preflight,
    then stop at Prepared. The stored switch is not changed; only this process reads it as off."""
    from miwa_ai.autodesign import adopt_publish
    original = adopt_publish.config

    def held():
        doc = original()
        doc.set(adopt_publish.SWITCH, 0)
        return doc
    adopt_publish.config = held
    try:
        yield
    finally:
        adopt_publish.config = original


def confirm_images(code, payload, token):
    from miwa_ai.autodesign import library
    product = library._product(code)
    seen = {c['selected'].name: c['selected'].sha256 for c in product['cards']}
    if seen != {r['asset']: r['sha256'] for r in payload['images']}:
        raise ValueError('图片已有更新，请刷新后重新确认整套成果')
    if not any(c['image_type'] == 'main' for c in product['cards']):
        raise ValueError('整套成果至少需要一张主图')
    if not any(c['image_type'] == 'sku' for c in product['cards']):
        raise ValueError('整套成果缺少SKU图')
    manual_flow(code, parent(code), product['cards'])
    with preparation_only():
        info = library.adoption_preview(code)
        result = library.adopt(code, list(seen), confirmation_token=info['token'])
    if result.get('delivery_error'):
        raise ValueError('图片已确认，但上架资料交接未完成：' + result['delivery_error'])
    return dict(message='成果已确认，正在自动生成上架资料并预检', adopted=result['adopted'])


def save_copy(code, payload, token):
    from miwa_ai.automation import COPY
    from miwa_ai.publish_content import validate_display_text
    item = parent(code)
    if str(item.modified) != payload['modified']:
        raise ValueError('商品资料已更新，请刷新后再修改')
    values = {k: str(v).strip() for k, v in payload['copy'].items() if k in COPY_KEYS}
    if len(values.get('title', '')) > 127 or len(values.get('catch_copy', '')) > 87:
        raise ValueError('日文标题最多127字，宣传短语最多87字')
    validate_display_text(dict(title=values.get('title', ''), tagline=values.get('catch_copy', '')))
    for key, value in values.items():
        item.set(COPY[key], value)
    item.save()
    import frappe
    frappe.db.commit()
    return dict(message='文案已保存到ERP')


def save_prices(code, payload, token):
    import frappe
    from miwa_ai import listing_flow
    result = listing_flow.prices(parent(code).name, payload['modified'], payload['rows'])
    frappe.db.commit()
    return dict(message='已保存 %s 个SKU售价' % result['saved'])


def recheck(code, payload, token):
    """Continue preparation after corrections, still without permission to publish."""
    from miwa_ai.autodesign import adopt_publish
    with preparation_only():
        return dict(message=adopt_publish.retry(code)['message'])


def publish(code, payload, token):
    """The one command that may write to Rakuten, for one product and its saved store."""
    from miwa_ai.autodesign import adopt_publish, library
    from miwa_ai.marker_intake import publishing_paused
    product = library._product(code)
    view = listing_view(code, parent(code), product['handoff'])
    if view.get('verified'):
        return dict(message='楽天已核实上架成功', url=view['url'])
    if not view['confirmed']:
        raise ValueError('图片成果尚未确认，或确认后有变化，请先确认整套成果')
    if view['store'] != payload['store']:
        raise ValueError('目标店铺已变化，请刷新后重新确认')
    if view.get('held'):
        raise ValueError('既有发布结果待核实，不能重复提交')
    if view['status'] in ('Publishing', 'Queued', 'Preparing', 'Analyzing'):
        return dict(message='后台正在处理，请等待结果')
    if not view['publishAuthorized'] and view['status'] != 'Prepared':
        raise ValueError('上架资料预检尚未通过，请先处理提示的问题')
    if publishing_paused(adopt_publish.SWITCH):
        raise ValueError('ERP楽天自动发布当前已暂停，未提交；请管理者在ERP开启后再上架')
    result = adopt_publish.retry(code)
    return dict(message='已提交楽天上架，后台上传、发布并回读核实' if result['queued'] else '后台已在处理此上架任务')


COMMANDS = dict(design_start=design_start, design_pause=design_pause, design_remake=design_remake, image_upload=image_upload,
    folder_list=folder_list, folder_import=folder_import, image_review=image_review, image_restore=image_restore,
    confirm_images=confirm_images, save_copy=save_copy, save_prices=save_prices, recheck=recheck, publish=publish)


def handle(request):
    import frappe
    from miwa_ai.autodesign import api
    action = request.get('action')
    if action == 'state':
        items = []
        for row in request['items'][:20]:
            try:
                items.append(dict(selectionId=row['selectionId'], itemCode=row['itemCode'], state=project(row['itemCode'])))
            except Exception as error:
                frappe.db.rollback()
                items.append(dict(selectionId=row['selectionId'], itemCode=row['itemCode'], error=readable(error)))
        return dict(items=items)
    if action == 'image':
        asset = frappe.get_doc(api.ASSET, request['assetId'])
        if asset.sha256 != request['sha256'] or api.access(asset.task).item_code != request['itemCode']:
            raise ValueError('图片版本已变化')
        content = api.image_bytes(api.raw(asset), 1000)
        return dict(base64=base64.b64encode(content).decode(), sha256=hashlib.sha256(content).hexdigest())
    if action == 'command':
        code = request['itemCode']
        item = parent(code)
        if str(item.get('custom_miwa_selection_id') or '') != str(request['selectionId']):
            raise ValueError('ERP商品与此选品记录不对应，未执行')
        return COMMANDS[request['kind']](code, request.get('payload') or {}, request['id'])
    raise ValueError('不支持的操作')


def readable(error):
    import frappe
    if isinstance(error, (ValueError, PermissionError, frappe.ValidationError)):
        from frappe.utils import strip_html
        return strip_html(str(error))[:1000]
    return 'ERP处理未完成：' + type(error).__name__


def main():
    os.chdir('/home/frappe/frappe-bench/sites')
    import frappe
    frappe.init(site=os.environ['MIWA_CONNECTOR_SITE'], sites_path='/home/frappe/frappe-bench/sites')
    frappe.connect()
    # Imported ERP code may print; stdout carries only this reply.
    out, sys.stdout = sys.stdout, sys.stderr
    try:
        frappe.set_user('Administrator')
        request = json.load(sys.stdin)
        reply = dict(status='succeeded', result=handle(request))
        frappe.db.commit()
    except Exception as error:
        frappe.db.rollback()
        reply = dict(status='failed', result=dict(message=readable(error)))
        if not isinstance(error, (ValueError, PermissionError, frappe.ValidationError)):
            frappe.log_error(title='AIONE商品上市桥接', message=frappe.get_traceback())
            frappe.db.commit()
    finally:
        sys.stdout = out
        frappe.destroy()
    print(json.dumps(reply, ensure_ascii=False, default=str))


if __name__ == '__main__':
    main()
