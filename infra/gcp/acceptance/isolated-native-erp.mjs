import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,isAbsolute,basename} from 'node:path';
export function nativeERP(kind,payload,config={}){
 const docker=config.dockerExecutable||'/usr/bin/docker';
 const app=config.appContainer||'aione-selection-candidate-erp';
 const database=config.databaseContainer||'aione-selection-candidate-db';
 if(app!=='aione-selection-candidate-erp'||database!=='aione-selection-candidate-db'||docker!=='/usr/bin/docker')throw Error('Unapproved cloud isolated target');
 if(!['formal_number','intake','inspect','profile','files'].includes(kind))throw Error('Unsupported isolated operation');
 const [db,target]=JSON.parse(execFileSync(docker,['inspect',database,app],{encoding:'utf8',windowsHide:true}));
 if(db.HostConfig.NetworkMode!=='none'||target.HostConfig.NetworkMode!=='container:'+db.Id||target.Mounts.some(m=>m.Type==='bind'&&m.RW)||Object.keys(db.HostConfig.PortBindings||{}).length)throw Error('Isolation mismatch');
 if(kind==='files'){
  const root=config.productRoot||fileURLToPath(new URL('./isolated-product-files/',import.meta.url));
  if(!isAbsolute(root)||basename(root)!=='isolated-product-files')throw Error('Dedicated isolated file root required');
  mkdirSync(join(root,'86000'),{recursive:true});
  execFileSync(docker,['cp',app+':/home/frappe/frappe-bench/sites/aione-selection-acceptance/template.xlsx',join(root,'template.xlsx')],{windowsHide:true});
  if(payload.action==='acknowledge'){
   const code=payload.payload.data.item_code;
   if(!/^(qat|zsq)\d+$/.test(code))throw Error('Unexpected isolated product path');
   execFileSync(docker,['cp',join(root,'86000',code),app+':/home/frappe/frappe-bench/sites/aione-selection-acceptance/86000/'],{windowsHide:true});
   execFileSync(docker,['exec','--user','0',app,'chown','-R','frappe:frappe','/home/frappe/frappe-bench/sites/aione-selection-acceptance/86000/'+code],{windowsHide:true});
  }
 }
 const code=`import os,json,sys,frappe
os.chdir('/home/frappe/frappe-bench/sites')
frappe.init(site='frontend',sites_path='/home/frappe/frappe-bench/sites');frappe.connect()
assert frappe.db.sql('SELECT DATABASE()')[0][0]=='restore_verify'
assert frappe.conf.db_host=='127.0.0.1'
frappe.set_user('Administrator')
try:
 request=json.load(sys.stdin)
 if request['kind']=='formal_number':
  from miwa_ai.selection_numbering import execute
  result=execute('formal_number',request['payload'])
 elif request['kind']=='intake':
  from miwa_ai.selection_product_intake import receive
  result={'status':'succeeded','result':receive(request['payload'])}
 elif request['kind']=='profile':
  result={'employeeId':frappe.db.get_value('Employee',{'custom_miwa_member_id':'86000'},'name')}
 elif request['kind']=='files':
  from miwa_ai.selection_product_files import prepare,acknowledge
  p=request['payload']
  result={'status':'succeeded','result':acknowledge(p['payload'],p['result']) if p.get('action')=='acknowledge' else prepare(p['payload'])}
 else:
  code=request['payload']['itemCode']
  assert code.startswith(('qat','zsq')) and code[3:].isdigit()
  result={'status':'succeeded','item':frappe.db.get_value('Item',code,['item_code','item_name','variant_of'],as_dict=True),'count':frappe.db.count('Item',{'item_code':code}),'variants':frappe.get_all('Item',filters={'variant_of':code},fields=['item_code','variant_of'])}
 print(json.dumps(result,ensure_ascii=False,default=str))
except Exception as error:
 frappe.db.rollback()
 print(json.dumps({'status':'failed','result':{'message':str(error)}},ensure_ascii=False))
finally:frappe.destroy()
`;
 const out=execFileSync(docker,['exec','-i','-w','/home/frappe/frappe-bench',app,'env/bin/python','-c',code],{input:JSON.stringify({kind,payload}),encoding:'utf8',maxBuffer:2*1024*1024,windowsHide:true});
 const result=JSON.parse(out.trim().split('\n').at(-1));
 if(kind==='files'&&payload.action!=='acknowledge'&&result.status==='succeeded'){
  if(result.result?.root!=='C:\\AIONE-Candidate'||config.productRoot!=='/srv/aione-acceptance/isolated-product-files')throw Error('Unapproved candidate host path mapping');
  result.result.root=config.productRoot;
 }
 return result;
}
