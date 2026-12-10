// Read-only verification. Never invokes copy/sync, writes product files, or reads WPS account caches.
import {readFile,lstat,realpath,mkdir,writeFile,rename,unlink,readdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,resolve,relative,isAbsolute,dirname,basename} from 'node:path';
const exec=promisify(execFile);
const hash=(bytes,kind='sha256')=>createHash(kind).update(bytes).digest('hex');
const safeName=n=>typeof n==='string' && n===basename(n) && !/[\\/:\x00-\x1f]/.test(n) && n!=='.' && n!=='..' && !!n;
export async function verifyCloudFiles(job,cfg,run=exec) {
  const receipt={receiptId:randomUUID(),generation:job.generation,checkedAt:new Date().toISOString(),wps:{state:'manual_required'},googleDrive:{state:'unavailable'}};
  try {
    const root=await realpath(cfg.localRoot),folder=await realpath(job.folder),rel=relative(root,folder);
    if(!rel||isAbsolute(rel)||rel.split(/[\\/]/).includes('..')||rel.split(/[\\/]/).length!==2||basename(folder)!==job.code)throw Error('Unsafe directory');
    for(const path of [job.folder,dirname(job.folder)])if((await lstat(path)).isSymbolicLink())throw Error('Symlink');
    const savedManifest=job.files.find(f=>f.name==='aione-manifest.json');
    if(!savedManifest)throw Error('No manifest');
    const manifestPath=join(folder,'aione-manifest.json');
    if((await lstat(manifestPath)).isSymbolicLink())throw Error('Symlink');
    const bytes=await readFile(manifestPath),manifest=JSON.parse(bytes),manifestHash=hash(bytes);
    if(manifestHash!==savedManifest.sha256.toLowerCase()||manifest.selectionId!==job.selectionId||manifest.itemCode!==job.code){receipt.googleDrive.state='local_changed';return receipt;}
    const expected=[...manifest.assets,{name:'aione-manifest.json',sha256:manifestHash}];
    if(expected.length<2||expected.length>1000||new Set(expected.map(f=>f.name.toLowerCase())).size!==expected.length||expected.some(f=>!safeName(f.name)||!(/^[a-f0-9]{64}$/i.test(f.sha256))))throw Error('Invalid manifest');
    const before=[];
    for(const f of expected){const path=join(folder,f.name);if((await lstat(path)).isSymbolicLink())throw Error('Symlink');const b=await readFile(path);if(hash(b)!==f.sha256.toLowerCase()){receipt.googleDrive.state='local_changed';return receipt;}before.push({name:f.name,size:b.length,md5:hash(b,'md5'),sha256:hash(b)});}
    const expectedRemote=cfg.scope==='selection-candidate'?'aione-selection-candidate:':'miwa-products:';
    if(cfg.remote!==expectedRemote)throw Error('Unexpected remote');
    if(cfg.scope==='selection-candidate'&&!/^[A-Za-z0-9_-]{10,}$/.test(cfg.rootFolderId||''))throw Error('Dedicated candidate folder required');
    const scopeArgs=cfg.scope==='selection-candidate'?['--drive-root-folder-id',cfg.rootFolderId]:[];
    const {stdout}=await run(cfg.rcloneExe,['lsjson',cfg.remote+rel.replaceAll('\\','/'),'--files-only','--hash','--config',cfg.rcloneConfig,...scopeArgs,'--contimeout','15s','--timeout','30s','--retries','1'],{windowsHide:true,timeout:60000,maxBuffer:8*1024*1024});
    const remote=JSON.parse(stdout);
    if(!Array.isArray(remote))throw Error('Invalid remote list');
    // Duplicate names, missing hashes or partial uploads must not count as success.
    const matched=before.every(f=>{const found=remote.filter(r=>r.Path===f.name&&!r.IsDir);return found.length===1&&found[0].Size===f.size&&(found[0].Hashes?.md5 || found[0].Hashes?.MD5)?.toLowerCase()===f.md5;});
    for(const f of before){const path=join(folder,f.name);if((await lstat(path)).isSymbolicLink()||hash(await readFile(path))!==f.sha256){receipt.googleDrive.state='local_changed';return receipt;}}
    receipt.googleDrive=matched?{state:'verified',method:'rclone-md5-manifest',fileCount:before.length,manifestSha256:manifestHash}:{state:'pending'};
  } catch {receipt.googleDrive={state:'unavailable'};}
  receipt.checkedAt=new Date().toISOString();return receipt;
}
export async function flushCloudReceipts(dir,api) {
  for(const file of (await readdir(dir)).filter(n=>/^[a-f0-9-]{36}\.json$/i.test(n))){
    const path=join(dir,file),entry=JSON.parse(await readFile(path,'utf8'));
    try{await api('/connector/commands/cloud-status/'+entry.jobId,entry.receipt);await unlink(path);}
    catch(e){if(e.status===409||e.status===404)await unlink(path);else throw e;}
  }
}
export async function processCloudStatus({api,stateRoot,run,config}) {
  if(!stateRoot)return;
  const dir=join(stateRoot,'cloud-receipts');await mkdir(dir,{recursive:true});
  await flushCloudReceipts(dir,api);
  // Isolated deployments supply their own directory/remote configuration.
  // Existing production callers retain their original configuration path.
  const cfg=config||JSON.parse(await readFile(join(dirname(stateRoot),'product-cloud-sync','copy-config.json'),'utf8'));
  const {jobs}=await api('/connector/commands/cloud-status/pending');
  for(const job of jobs){
    if(!/^[a-f0-9-]{36}$/i.test(job.id))throw Error('Invalid job ID');
    const receipt=await verifyCloudFiles(job,cfg,run),path=join(dir,job.id+'.json');
    await writeFile(path+'.tmp',JSON.stringify({jobId:job.id,receipt}));await rename(path+'.tmp',path);
    await flushCloudReceipts(dir,api);
  }
}
