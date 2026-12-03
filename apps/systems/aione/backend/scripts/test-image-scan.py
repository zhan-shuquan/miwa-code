"""Filesystem boundary tests. Temporary files only, no ERP connection or paid calls.

The existing ERP discovery API is injected; actual byte reading, hash checks,
image decoding, identity mapping and Windows display mapping use the V2 adapter.
"""
import hashlib, runpy, sys, tempfile, types, unittest
from pathlib import Path, PureWindowsPath
from PIL import Image

class ScanTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='aione-image-test-')
        self.root=Path(self.temp.name);self.folder=self.root/'employee'/'test001';self.folder.mkdir(parents=True)
        self.rows=[]
        def discover(*args,**kwargs):return {'folder':str(self.folder),'images':self.rows}
        def image_path(local,row):
            p=(Path(local['folder'])/row['name']).resolve()
            if not p.is_relative_to(Path(local['folder']).resolve()):raise ValueError('outside')
            return p
        self.discovery=types.SimpleNamespace(discover=discover,image_path=image_path)
        self.paths=types.SimpleNamespace(root=lambda:str(self.root),windows_root=lambda:PureWindowsPath('D:/Products'))
        fake=types.ModuleType('frappe');fake.db=types.SimpleNamespace(get_value=lambda *a,**kw:'test001')
        fake.get_meta=lambda *a:types.SimpleNamespace(has_field=lambda f:True)
        fake.get_all=lambda *a,**kw:[{'name':'stable-variant-001','item_name':'Black','custom_miwa_local_image_stem':'test001_c01'}]
        class Row(dict):
            __getattr__=dict.get
        fake.get_all=lambda *a,**kw:[Row(name='stable-variant-001',item_name='Black',custom_miwa_local_image_stem='test001_c01')]
        self.previous={k:sys.modules.get(k) for k in ['frappe','miwa_ai']}
        sys.modules['frappe']=fake
        module=types.ModuleType('miwa_ai');module.local_images=self.discovery;module.product_paths=self.paths;sys.modules['miwa_ai']=module
        self.adapter=runpy.run_path(str(Path(__file__).with_name('erp-artwork-read.py')),run_name='adapter_test')
    def tearDown(self):
        for key,value in self.previous.items():
            if value is None:sys.modules.pop(key,None)
            else:sys.modules[key]=value
        self.temp.cleanup()
    def add(self,name,kind='gallery'):
        path=self.folder/name;Image.new('RGB',(40,40),'white').save(path)
        self.rows.append({'name':name,'kind':kind,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
        return path
    def test_real_files_mapping_and_version(self):
        self.add('test001_01.jpg');path=self.add('test001_c01.jpg','sku')
        first=self.adapter['scan_v2']('test001')
        self.assertEqual(first['assets'][1]['skuIds'],['stable-variant-001'])
        self.assertEqual(first['folder'],r'D:\Products\employee\test001')
        Image.new('RGB',(40,40),'black').save(path)
        with self.assertRaisesRegex(ValueError,'version_changed'):self.adapter['scan_v2']('test001')
        self.rows[1]['sha256']=hashlib.sha256(path.read_bytes()).hexdigest()
        changed=self.adapter['scan_v2']('test001')
        self.assertEqual(first['assets'][1]['id'],changed['assets'][1]['id'])
        self.assertNotEqual(first['assets'][1]['sha256'],changed['assets'][1]['sha256'])
        self.assertEqual(first['assets'][0],changed['assets'][0])
    def test_empty_folder_and_legacy_are_explicit(self):
        self.assertEqual(self.adapter['scan_v2']('test001')['assets'],[])
        self.add('test001_01.jpg');self.paths.root=lambda:str(self.root/'other-root')
        self.assertEqual(self.adapter['scan_v2']('test001')['location'],'legacy')
    def test_unmapped_sku_never_guessed_from_ordinal(self):
        self.add('test001_c02.jpg','sku')
        self.assertEqual(self.adapter['scan_v2']('test001')['assets'][0]['skuIds'],[])
    def test_corrupt_file_fails_complete_scan(self):
        path=self.add('test001_01.jpg');path.write_bytes(b'not-an-image')
        self.rows[0]['sha256']=hashlib.sha256(path.read_bytes()).hexdigest()
        with self.assertRaises(Exception):self.adapter['scan_v2']('test001')

if __name__=='__main__':unittest.main()
