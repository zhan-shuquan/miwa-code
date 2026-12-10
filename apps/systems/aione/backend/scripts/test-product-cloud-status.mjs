import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {verifyCloudFiles,flushCloudReceipts,processCloudStatus} from './product-cloud-status.mjs';
import {validateCloudReceipt,cloudGeneration} from '../src/services/selection-cloud-status.js';
const hash=(b,a='sha256')=>createHash(a).update(b).digest('hex');
const root=await mkdtemp(join(tmpdir(),'aione-cloud-test-')),folder=join(root,'employee','qat999');await mkdir(folder,{recursive:true});
const content=Buffer.from('existing product data');await writeFile(join(folder,'SKU.xlsx'),content);
const manifest=Buffer.from(JSON.stringify({selectionId:'fixture',itemCode:'qat999',assets:[{name:'SKU.xlsx',sha256:hash(content)}]}));await writeFile(join(folder,'aione-manifest.json'),manifest);
const job={id:randomUUID(),selection_id:'fixture',selectionId:'fixture',code:'qat999',folder,status:'succeeded',files:[{name:'aione-manifest.json',sha256:hash(manifest)}]};job.result={state:'saved',erpVerified:true,files:job.files,folder};job.generation=cloudGeneration(job);
const cfg={localRoot:root,remote:'miwa-products:',rcloneExe:'fixture',rcloneConfig:'fixture'};
const rows=[['SKU.xlsx',content],['aione-manifest.json',manifest]].map(([Path,b])=>({Path,Size:b.length,Hashes:{md5:hash(b,'md5')}}));
const run=async(_exe,args)=>{assert.equal(args[0],'lsjson');return{stdout:JSON.stringify(rows)}};
const good=await verifyCloudFiles(job,cfg,run);assert.equal(good.googleDrive.state,'verified');assert.equal(good.googleDrive.fileCount,2);assert.equal(good.wps.state,'manual_required');validateCloudReceipt(good,job);
for(const list of [rows.slice(1),[...rows,rows[0]],rows.map(r=>({...r,Hashes:{}})),rows.map(r=>({...r,Size:r.Size+1}))])assert.equal((await verifyCloudFiles(job,cfg,async()=>({stdout:JSON.stringify(list)}))).googleDrive.state,'pending');
assert.equal((await verifyCloudFiles(job,cfg,async()=>{throw Error('network')})).googleDrive.state,'unavailable');
assert.equal((await verifyCloudFiles({...job,folder:root},cfg,run)).googleDrive.state,'unavailable');
await writeFile(join(folder,'SKU.xlsx'),'manual change');assert.equal((await verifyCloudFiles(job,cfg,run)).googleDrive.state,'local_changed');await writeFile(join(folder,'SKU.xlsx'),content);
assert.equal((await verifyCloudFiles(job,cfg,async()=>{await writeFile(join(folder,'SKU.xlsx'),'concurrent change');return{stdout:JSON.stringify(rows)}})).googleDrive.state,'local_changed');
assert.throws(()=>validateCloudReceipt({...good,generation:'old'},job));assert.throws(()=>validateCloudReceipt({...good,wps:{state:'verified'}},job));assert.throws(()=>validateCloudReceipt({...good,googleDrive:{state:'verified'}},job));
const dir=join(root,'outbox');await mkdir(dir);const path=join(dir,job.id+'.json');await writeFile(path,JSON.stringify({jobId:job.id,receipt:good}));
await assert.rejects(flushCloudReceipts(dir,async()=>{throw Error('offline')}));assert.equal((await readdir(dir)).length,1);
await flushCloudReceipts(dir,async(_p,r)=>assert.equal(r.receiptId,good.receiptId));assert.equal((await readdir(dir)).length,0);
await writeFile(path,JSON.stringify({jobId:job.id,receipt:good}));await flushCloudReceipts(dir,async()=>{throw Object.assign(Error('stale'),{status:409})});assert.equal((await readdir(dir)).length,0);
assert.equal(hash(await readFile(join(folder,'aione-manifest.json'))),hash(manifest));
await writeFile(join(folder,'SKU.xlsx'),content);
const candidate={...cfg,scope:'selection-candidate',remote:'aione-selection-candidate:',rootFolderId:'isolated-fixture-root'};
let requests=0;
await processCloudStatus({stateRoot:join(root,'candidate-state'),config:candidate,run:async(exe,args)=>{
 assert.equal(args[1],'aione-selection-candidate:employee/qat999');return run(exe,args);
},api:async(path,receipt)=>{
 requests++;
 if(!receipt){assert.equal(path,'/connector/commands/cloud-status/pending');return {jobs:[job]};}
 assert.equal(path,'/connector/commands/cloud-status/'+job.id);
 assert.equal(receipt.googleDrive.state,'verified');validateCloudReceipt(receipt,job);
}});
assert.equal(requests,2);
assert.equal((await verifyCloudFiles(job,{...candidate,remote:'miwa-products:'},()=>{throw Error('must not call production remote')})).googleDrive.state,'unavailable');
assert.equal((await verifyCloudFiles(job,{...cfg,remote:candidate.remote},run)).googleDrive.state,'unavailable');
assert.equal((await verifyCloudFiles(job,{...candidate,rootFolderId:undefined},run)).googleDrive.state,'unavailable');
const copied=new Map();let copyCount=0;let stagingPath;
const copyConfig={...candidate,copyBeforeVerify:true};
const copyRun=async(_exe,args)=>{
 const remote='aione-selection-candidate:employee/qat999/_generations/'+job.generation;
 if(args[0]==='copy'){
  copyCount++;stagingPath=args[1];assert.equal(args[2],remote);
  assert.ok(args.includes('--immutable'));assert.ok(args.includes('--checksum'));
  assert.equal(args[args.indexOf('--drive-root-folder-id')+1],candidate.rootFolderId);
  for(const name of await readdir(stagingPath))copied.set(name,await readFile(join(stagingPath,name)));
  assert.deepEqual([...copied.keys()].sort(),['SKU.xlsx','aione-manifest.json']);
  return {stdout:''};
 }
 assert.equal(args[0],'lsjson');assert.equal(args[1],remote);
 return {stdout:JSON.stringify([...copied].map(([Path,b])=>({Path,Size:b.length,Hashes:{md5:hash(b,'md5')}})))};
};
await writeFile(join(folder,'unrelated-private-file.txt'),'must never leave local storage');
assert.equal((await verifyCloudFiles(job,copyConfig,copyRun)).googleDrive.state,'verified');
await assert.rejects(readdir(stagingPath),{code:'ENOENT'});
assert.equal((await verifyCloudFiles(job,copyConfig,copyRun)).googleDrive.state,'verified');assert.equal(copyCount,2);
assert.equal((await verifyCloudFiles(job,{...cfg,copyBeforeVerify:true},()=>{throw Error('production copy must not run')})).googleDrive.state,'unavailable');
assert.equal((await verifyCloudFiles({...job,generation:'../unsafe'},copyConfig,()=>{throw Error('unsafe generation must not run')})).googleDrive.state,'unavailable');
assert.equal((await verifyCloudFiles(job,copyConfig,async()=>{throw Error('immutable destination conflict')})).googleDrive.state,'unavailable');
await writeFile(join(folder,'SKU.xlsx'),'changed since manifest');
assert.equal((await verifyCloudFiles(job,copyConfig,()=>{throw Error('changed file must not upload')})).googleDrive.state,'local_changed');
await writeFile(join(folder,'SKU.xlsx'),content);
console.log('PASS cloud verification: full hashes, missing/duplicate/unknown hashes, network, local/concurrent edits, traversal, WPS honesty, stale receipts and durable retry');
console.log('PASS candidate outbound: manifest-only staged copy, immutable generations, retry, readback hashes, no production copy, no unrelated file upload');
