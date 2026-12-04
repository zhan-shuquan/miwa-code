import os,json,hashlib,sys
import frappe
os.chdir('/home/frappe/frappe-bench/sites')
frappe.init(site='miwa-dev.localhost');frappe.connect();frappe.set_user('Administrator')
try:
 from miwa_ai.employee_master import install_platform_permissions,PLATFORM_ROLE_PROFILE_FIELD,platform_permissions,business_permissions
 # Explicit migration input is the previously deployed administrator set, never a recurring allowlist.
 admins=set(sys.argv[1:]);assert admins=={'86000'},'This reviewed rollout preserves the current sole invitation administrator'
 fields=['name','status','custom_miwa_member_id','custom_miwa_aione_role_profile','custom_miwa_aione_login_enabled','custom_miwa_aione_email_verified_hash','company_email','personal_email']
 def snapshot():return frappe.get_all('Employee',fields=fields,order_by='name')
 before=snapshot();before_permissions={r.name:business_permissions(r.name) for r in before}
 assert len([r for r in before if r.custom_miwa_member_id in admins])==len(admins)
 backup=frappe.get_site_path('private','backups','20261204-platform-role-migration-before.json')
 if not os.path.exists(backup):
  with open(backup,'x') as f:json.dump({'employees':before,'businessPermissions':before_permissions},f,default=str)
 install_platform_permissions()
 for row in before:
  if row.custom_miwa_member_id not in admins:continue
  doc=frappe.get_doc('Employee',row.name)
  assert not doc.get(PLATFORM_ROLE_PROFILE_FIELD) or doc.get(PLATFORM_ROLE_PROFILE_FIELD)=='AIONE-员工邀请管理员'
  if not doc.get(PLATFORM_ROLE_PROFILE_FIELD):
   doc.set(PLATFORM_ROLE_PROFILE_FIELD,'AIONE-员工邀请管理员');doc.save()
   doc.add_comment('Info','将既有AIONE邀请管理员权限等效迁入ERP原生角色维护；不改变业务角色、登录开关或账号凭证。')
 after=snapshot();assert before==after,'Existing employee fields changed'
 assert before_permissions=={r.name:business_permissions(r.name) for r in after}
 enabled=[r.custom_miwa_member_id for r in after if platform_permissions(r.name)['manageInvitations']]
 assert set(enabled)==admins
 frappe.db.commit();frappe.clear_cache(doctype='Employee')
 print(json.dumps({'migratedAdmins':enabled,'existingEmployeeFieldsUnchanged':True,'businessPermissionsUnchanged':True,'digest':hashlib.sha256(json.dumps(before,sort_keys=True,default=str).encode()).hexdigest()}))
except:
 frappe.db.rollback();raise
finally:frappe.destroy()
