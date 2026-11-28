import importlib.util,sys,types,tempfile,unittest,json
from pathlib import Path
from unittest.mock import Mock
frappe=types.ModuleType('frappe');frappe.whitelist=lambda:lambda f:f
frappe.throw=lambda message:(_ for _ in ()).throw(ValueError(message))
frappe.db=Mock();frappe.db.exists.return_value=False
frappe.get_all=Mock(return_value=[])
sys.modules['frappe']=frappe
pkg=types.ModuleType('miwa_ai');sys.modules['miwa_ai']=pkg
paths=types.ModuleType('miwa_ai.product_paths');paths.CONFIG='MIWA Folder Intake Settings';pkg.product_paths=paths;sys.modules[paths.__name__]=paths
master=types.ModuleType('miwa_ai.employee_master');master.require_directory_access=Mock();sys.modules[master.__name__]=master
spec=importlib.util.spec_from_file_location('directory',str(Path(__file__).with_name('employee_product_directory.py')))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Doc(dict):
    __getattr__=dict.get
    def get_doc_before_save(self):return self.get('_previous')
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);(self.root/'employee').mkdir()
        paths.root=lambda:str(self.root);paths.settings=lambda:{'custom_selection_directory_map':'{}'}
        frappe.get_all.return_value=[];frappe.db.exists.return_value=False
    def tearDown(self):self.tmp.cleanup()
    def doc(self,**kw):return Doc(name='test',status='Active',custom_miwa_member_id='test',custom_miwa_item_prefix='qa',custom_miwa_product_directory='employee',**kw)
    def test_existing_directory(self):self.assertEqual(m.check_directory('employee'),self.root/'employee')
    def test_reject_traversal(self):
        for value in ['', '..','../escape','C:\\foo','/tmp','missing','employee ']:
            with self.assertRaises(ValueError):m.check_directory(value)
    def test_require_directory(self):
        d=self.doc();d[m.FIELD]=''
        with self.assertRaisesRegex(ValueError,'配置'):m.validate_employee(d)
    def test_duplicate_employee_directory(self):
        frappe.get_all.return_value=[{m.FIELD:'EMPLOYEE'}]
        with self.assertRaisesRegex(ValueError,'其他员工'):m.validate_employee(self.doc())
    def test_historical_mapping_not_rebound(self):
        paths.settings=lambda:{'custom_selection_directory_map':json.dumps({'qa':'old'})}
        with self.assertRaisesRegex(ValueError,'历史目录'):m.validate_employee(self.doc())
    def test_unchanged_employee_not_blocked_by_offline_disk(self):
        d=self.doc();d['_previous']=Doc(d);paths.root=lambda: '/nonexistent'
        m.validate_employee(d)
    def test_history_directory_change_requires_review(self):
        d=self.doc();d['_previous']=Doc({m.FIELD:'old',m.PREFIX:'qa'});frappe.db.exists.return_value=True
        with self.assertRaisesRegex(ValueError,'单独审核'):m.validate_employee(d)
    def test_ready_only_available(self):
        paths.settings=lambda:{'custom_selection_directory_map':json.dumps({'qa':'employee','bad':'missing'})}
        self.assertEqual(m.ready_prefixes(),['qa'])
    def test_valid_employee(self):m.validate_employee(self.doc())
    def test_intake_preflight_before_insert(self):
        code=Path(__file__).with_name('selection_product_intake.py').read_text(encoding='utf-8-sig')
        self.assertLess(code.index('prepare_product_files(payload)'),code.index("doc = frappe.new_doc('Item')"))
        self.assertLess(code.index('return result(frappe.get_doc'),code.index('prepare_product_files(payload)'))
unittest.main()

