"""Pure ERP role projection tests; no real ERP writes or credentials."""
import importlib.util,sys,types,pathlib,unittest
path=pathlib.Path(__file__).resolve().parents[5]/'docs/employee-auth-erp/employee_master.py'
frappe=types.ModuleType('frappe');sys.modules['frappe']=frappe
frappe.whitelist=lambda:lambda f:f
spec=importlib.util.spec_from_file_location('employee_master_test',path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Tests(unittest.TestCase):
 def setUp(self):
  self.profile=None;self.roles=[];self.disabled=set()
  frappe.get_meta=lambda _:types.SimpleNamespace(has_field=lambda _:True)
  frappe.db=types.SimpleNamespace(get_value=lambda *a:self.profile)
  frappe.get_doc=lambda *a:types.SimpleNamespace(roles=[types.SimpleNamespace(role=r) for r in self.roles])
  frappe.get_all=lambda *a,**kw:[r for r in self.roles if r not in self.disabled]
 def test_unassigned_denied(self):self.assertEqual(m.platform_permissions('employee'),{'manageInvitations':False})
 def test_native_role_grant_and_clear(self):
  self.profile='configured';self.roles=['AIONE-员工邀请管理'];self.assertTrue(m.platform_permissions('employee')['manageInvitations'])
  self.roles=[];self.assertFalse(m.platform_permissions('employee')['manageInvitations'])
 def test_disabled_role_denied(self):
  self.profile='configured';self.roles=['AIONE-员工邀请管理'];self.disabled=set(self.roles);self.assertFalse(m.platform_permissions('employee')['manageInvitations'])
 def test_business_admin_not_platform_admin(self):
  self.profile='business';self.roles=list(m.BUSINESS_ROLES.values());self.assertFalse(m.platform_permissions('employee')['manageInvitations']);self.assertTrue(all(m.business_permissions('employee').values()))
if __name__=='__main__':unittest.main()
