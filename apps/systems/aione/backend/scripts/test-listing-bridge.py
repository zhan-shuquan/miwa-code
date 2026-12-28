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
print('listing bridge rules passed')
