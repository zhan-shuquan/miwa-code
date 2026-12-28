"""Pure rules of the ERP bridge: option names, picture-to-variant links, outdated pictures."""
import importlib.util, pathlib
sp=importlib.util.spec_from_file_location('b',pathlib.Path(__file__).with_name('erp-listing-flow.py'));b=importlib.util.module_from_spec(sp);sp.loader.exec_module(b)
class D(dict):
    __getattr__=dict.get
plan={'images':[{'slot':'c01','shot':'sku','sku_code':'S4','copy':'商品\nブルー'},{'slot':'c02','shot':'sku','sku_code':'x1','copy':'商品\n赤'},{'slot':'01','shot':'main','copy':'x'}],'runtime':{'revisions':[]}}
assert b.planned_skus(plan,[D(name='x1'),D(name='x4',custom_miwa_supplier_sku_id='S4')])=={'c01':('x4','ブルー'),'c02':('x1','赤')}
assert b.relabel(plan,plan['images'][0],'黒')=='商品\n黒'
one={'images':[{'slot':'c01','shot':'sku','copy':'商品\nグレー'}]};assert b.relabel(one,one['images'][0],'黒')=='商品\n黒'
one={'images':[{'slot':'c01','shot':'sku','copy':'グレー'}]};assert b.relabel(one,one['images'][0],'黒')=='黒'
v=lambda n,t,h,m=False:D(name=n,creation=t,sha256=h,manual_version=m)
c=lambda *vs:{'slot':'c01','selected':vs[0],'versions':list(vs)}
old=v('a','2026-01-01','h1')
assert not b.outdated(c(old),plan)
plan['runtime']['revisions']=[{'at':'2026-01-02','images':[{'slot':'c01','copy':'商品\nグレー'}]}]
assert b.outdated(c(old),plan)
assert not b.outdated(c(v('b','2026-01-03','h2'),old),plan)
assert b.outdated(c(v('r','2026-01-04','h1',True),v('b','2026-01-03','h2'),old),plan)   # restored old picture
assert not b.outdated(c(v('m','2026-01-03','h3',True),old),plan)
plan['images'][0]['copy']='商品\nグレー';assert not b.outdated(c(old),plan)          # renamed back

# ERP's validator returns a reason, or None when the value is acceptable.
import sys, types
frappe, erp, nav = types.ModuleType('frappe'), types.ModuleType('miwa_ai'), types.ModuleType('miwa_ai.navigation')
frappe.db = types.SimpleNamespace(commit=lambda: None)
nav.TABLE, nav.valid_value = 'attributes', lambda rule, value, unit: None if value.isdigit() else '数値で入力'
erp.navigation = nav
sys.modules.update({'frappe': frappe, 'miwa_ai': erp, 'miwa_ai.navigation': nav})
class Row(D):
    __setattr__ = dict.__setitem__
row, saved = Row(name='r1', attribute_name='最大圧力', attribute_value='5'), []
b.parent = lambda code: D(modified='m', attributes=[row], save=lambda: saved.append(row['attribute_value']))
b.save_attributes('x', dict(modified='m', rows=[dict(row='r1', value='1000')]), 't')
assert saved == ['1000']
try:
    b.save_attributes('x', dict(modified='m', rows=[dict(row='r1', value='abc')]), 't')
    raise AssertionError('invalid attribute accepted')
except ValueError as error:
    assert '数値で入力' in str(error)
b.save_attributes('x', dict(modified='m', rows=[dict(row='r1', value='')]), 't')
assert saved == ['1000', '']
print('listing bridge rules passed')
