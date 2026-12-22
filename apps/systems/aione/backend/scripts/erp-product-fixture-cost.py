"""Local fixture only: run the existing pinned ERP calculator on synthetic inputs."""
import sys,json,os,importlib.util,hashlib
from pathlib import Path
sys.stdout.reconfigure(encoding='utf-8');sys.stdin.reconfigure(encoding='utf-8')
request=json.load(sys.stdin)
snapshot=json.loads(Path(request['snapshot']).read_text(encoding='utf-8-sig'))
source=snapshot['rules']['source']
if hashlib.sha256(source.encode()).hexdigest()!=snapshot['rules']['sha256']:raise ValueError('rule mismatch')
os.environ['ERP_REVIEWED_RULE_SHA256']=snapshot['rules']['sha256']
spec=importlib.util.spec_from_file_location('cost',Path(__file__).parent.parent/'src/services/erp-cost-runner.py')
runner=importlib.util.module_from_spec(spec);spec.loader.exec_module(runner)
base=dict(custom_单个采购价=3.75,custom_单个净重g=100,custom_套装数量=1,custom_国际物流方式='空运大件（普货）',custom_中国包装方式='原装',custom_日本包装物='A4信封',custom_日本发货尺寸='3cm厚',custom_aione_coupon=0,custom_aione_points=0,custom_aione_ads=0,custom_aione_other=0)
print(json.dumps([runner.calculate(snapshot,dict(base,custom_实际售价=price)) for price in request['prices']],ensure_ascii=False))
