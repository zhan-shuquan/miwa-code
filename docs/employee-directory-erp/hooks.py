app_name = 'miwa_ai'
app_title = '美和ERP'
app_publisher = 'MIWA'
app_description = 'Product copy drafts'
app_email = 'admin@example.invalid'
app_license = 'MIT'
after_install = 'miwa_ai.setup.install'

extend_doctype_class = {'File': ['miwa_ai.erp_image_upload.ProductImageFileMixin']}
doc_events = {'MIWA Platform Store': {'before_insert':'miwa_ai.store_manager.before_validate','before_validate':['miwa_ai.store_manager.before_validate','miwa_ai.api_expiry.validate']}, 'Item': {'before_validate': 'miwa_ai.product_defaults.apply', 'on_update': ['miwa_ai.item_notices.after_update','miwa_ai.automation.after_update']},
              'MIWA Listing Task': {'before_validate':'miwa_ai.automation.validate_task','on_update':['miwa_ai.automation.task_updated','miwa_ai.automation_events.safe_listing_updated']}}
doctype_js = {'Item': 'public/js/item_entry.js', 'Employee': 'public/js/employee_auth.js'}
doctype_list_js = {'Item': 'public/js/item_entry.js'}

doc_events['MIWA Design Template'] = {'validate': 'miwa_ai.autodesign.templates.validate'}

scheduler_events = {'cron': {'* * * * *': ['miwa_ai.autodesign.flow.sweep', 'miwa_ai.automation.tick']}}

# Presentation hooks only. Native navigation JSON is loaded by an authorized migration.
app_logo_url = '/assets/miwa_ai/images/miwa-erp.svg'
app_include_js = ['/assets/miwa_ai/js/ui_branding.js?v=20261102-nav4', '/assets/miwa_ai/js/desktop_notifications.js?v=20261105-2']
app_include_css = ['/assets/miwa_ai/css/ui_branding.css?v=20261102-nav4']
extend_bootinfo = ['miwa_ai.ui_branding.extend_bootinfo']
update_website_context = ['miwa_ai.ui_branding.website_context']
web_include_js = ['/assets/miwa_ai/js/login_branding.js']

doc_events['ToDo']={'validate':'miwa_ai.automation_events.validate_todo','on_update':'miwa_ai.automation_events.todo_updated'}
doc_events['Notification']={'validate':'miwa_ai.automation_events.validate_rule'}
scheduler_events['cron']['0 9 * * *']=['miwa_ai.automation_events.digest']

doc_events['MIWA Folder Intake Settings']={'validate':'miwa_ai.product_path_setup.validate'}

# Stage 1 settings validation only; no business reader or scheduler changes.
doc_events['MIWA Business Parameters']={'validate':'miwa_ai.business_parameters_stage1.validate_drafts'}
doc_events['Item Group']={'validate':'miwa_ai.business_parameters_stage1.validate_drafts'}

# Disabled-by-default cross-store plans use native Scheduler and the existing dedicated queue.
doc_events['MIWA Platform Store']['validate']='miwa_ai.scheduled_cross_store.validate_store'
scheduler_events['cron']['*/5 * * * *']=['miwa_ai.scheduled_cross_store.tick']
extend_doctype_class['Scheduled Job Type']=['miwa_ai.scheduled_cross_store.ScheduledQueueMixin']

# ERP is the sole employee master; additive, idempotent schema migration.
after_install = [after_install, "miwa_ai.employee_master.install"]
after_migrate = ["miwa_ai.employee_master.install"]
doc_events["Employee"] = {"validate": "miwa_ai.employee_master.validate_identity"}

# Isolated general workers only; dedicated business workers retain their own controls.
before_job = [*globals().get("before_job", []), "miwa_ai.dev_background.before_job"]

# Stable ERP SKU identity and bilingual display names, independent of platform IDs.
doc_events['Item']['before_insert'] = 'miwa_ai.sku_identity.before_insert'
_previous_item_validate = doc_events['Item'].get('before_validate', [])
if isinstance(_previous_item_validate, str): _previous_item_validate = [_previous_item_validate]
doc_events['Item']['before_validate'] = _previous_item_validate + ['miwa_ai.sku_identity.update_display']
after_migrate = list(after_migrate) + ['miwa_ai.sku_identity.install']

# Employee directory maintenance preserves identity/auth validation.
doc_events["Employee"]["validate"] = ["miwa_ai.employee_master.validate_identity", "miwa_ai.employee_product_directory.validate_employee"]
doc_events["Employee"]["on_update"] = "miwa_ai.employee_product_directory.update_mapping"
after_migrate = list(after_migrate) + ["miwa_ai.employee_product_directory.install"]
