"""Restricted outbound-connector bridge: Employee business role only; no item APIs."""
import os,sys,json,re,datetime
import frappe

KEYS=('research','collect','assign','manage')

def apply(command):
    from miwa_ai.employee_master import directory,business_permissions,BUSINESS_ROLES,ROLE_PROFILE_FIELD
    if set(command)-{'id','memberId','employeeId','actor','actorEmployeeId','expectedVersion','before','business','status','createdAt','expiresAt'}:
        raise ValueError('Unsupported permission command')
    if not re.fullmatch(r'[a-f0-9-]{36}',command.get('id','')) or command.get('status')!='queued':
        raise ValueError('Invalid command')
    desired=command.get('business')
    if not isinstance(desired,dict) or set(desired)!=set(KEYS) or any(type(v)!=bool for v in desired.values()):
        raise ValueError('Only daily business permissions are supported')
    if datetime.datetime.fromisoformat(command['expiresAt'].replace('Z','+00:00'))<datetime.datetime.now(datetime.timezone.utc):
        raise ValueError('Expired command')
    # Lock existing employees; no creation, login/email/password or status changes.
    names=sorted(set([command['employeeId'],command['actorEmployeeId']]))
    for name in names:
        if not frappe.db.sql('SELECT name FROM `tabEmployee` WHERE name=%s FOR UPDATE',(name,)):
            raise ValueError('Employee missing')
    rows=directory()['employees']
    actor=next((e for e in rows if e['employeeId']==command['actorEmployeeId'] and e['memberId']==command['actor']),None)
    employee=next((e for e in rows if e['employeeId']==command['employeeId'] and e['memberId']==command['memberId']),None)
    if not actor or actor['status']!='Active' or not actor.get('loginEnabled') or not (actor.get('businessPermissions') or {}).get('manageGrants'):
        raise ValueError('Actor permission revoked')
    if not employee or employee['status']!='Active' or not employee.get('loginEnabled'):
        raise ValueError('Target disabled')
    before=employee.get('businessPermissions') or {}
    if before.get('manageGrants')!=command['before'].get('manageGrants'):
        raise ValueError('Sensitive permission changed; refresh required')
    if all(before.get(k)==desired[k] for k in KEYS):
        return {'id':command['id'],'status':'applied'}
    if employee['version']!=command['expectedVersion'] or before!=command['before']:
        raise ValueError('Employee changed; refresh required')
    permissions={**desired,'manageGrants':before.get('manageGrants') is True}
    ordered=list(KEYS)+['manageGrants']
    profile='AIONE-业务配置-'+''.join('1' if permissions[k] else '0' for k in ordered)
    roles={BUSINESS_ROLES[k] for k in ordered if permissions[k]}
    for role in roles:
        if not frappe.db.exists('Role',{'name':role,'disabled':0}):
            raise ValueError('Required role unavailable')
    if frappe.db.exists('Role Profile',profile):
        if {r.role for r in frappe.get_doc('Role Profile',profile).roles}!=roles:
            raise ValueError('Role profile conflict')
    else:
        frappe.get_doc({'doctype':'Role Profile','role_profile':profile,'roles':[{'role':r} for r in sorted(roles)]}).insert()
    doc=frappe.get_doc('Employee',employee['employeeId'])
    doc.set(ROLE_PROFILE_FIELD,profile)
    doc.save()
    if business_permissions(doc.name)!=permissions:
        raise ValueError('Permission readback mismatch')
    doc.add_comment('Info',text='AIONE后台业务权限保存；操作会员号：'+command['actor']+'；请求：'+command['id']+'；日常权限：'+json.dumps(desired,ensure_ascii=False)+'；敏感管理权限未变更。')
    return {'id':command['id'],'status':'applied'}

def main():
    if os.environ.get('AIONE_EMPLOYEE_PERMISSION_WRITEBACK')!='true':
        raise RuntimeError('Employee permission writeback disabled')
    command=json.load(sys.stdin)
    os.chdir('/home/frappe/frappe-bench/sites')
    frappe.init(site=os.environ['MIWA_CONNECTOR_SITE'],sites_path='/home/frappe/frappe-bench/sites');frappe.connect()
    try:
        frappe.set_user('Administrator')
        result=apply(command)
        frappe.db.commit()
        print(json.dumps(result))
    except Exception:
        frappe.db.rollback()
        print(json.dumps({'id':command.get('id'),'status':'rejected'}))
    finally:
        frappe.destroy()

if __name__=='__main__':main()
