// Local-only acceptance harness. Never imported by the production server.
import express from 'express';
import {once} from 'node:events';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp} from '../src/http/employee-auth.js';
import {createEmployeeDeviceGateway} from '../src/http/employee-device-gateway.js';
import {installRequestBodyParsers} from '../src/http/request-body.js';
if(process.env.NODE_ENV==='production')throw Error('Acceptance harness cannot run in production');
const port=18765,base='http://127.0.0.1:'+port,formal='https://aione.miwa-happyhouse.com';
const schema='test_discovery_acceptance_'+crypto.randomUUID().replaceAll('-','');
const f=await activationFixture({schema}),p=f.pool;
for(const file of ['0210_product_discovery.sql','0214_device_authorization.sql']){
  let sql=await readFile(new URL('../../../../../data-code/migrations/'+file,import.meta.url),'utf8');
  if(file.startsWith('0210'))sql=sql.replace(/CREATE TABLE IF NOT EXISTS discovery_selection_links[^;]+;/,'');
  await p.query(sql);
}
await p.query('CREATE TABLE IF NOT EXISTS discovery_selection_links(record_id TEXT PRIMARY KEY,selection_id TEXT,purchase_key TEXT)');
const e=await f.add(),old=e.memberId;
e.memberId='DISCOVERY-TEST';e.name='商品发现候选验收员工';e.loginEmail='discovery-test@example.invalid';e.businessPermissions.collect=true;
await p.query('UPDATE people SET id=$1,display_name=$2 WHERE id=$3',[e.memberId,e.name,old]);await f.sync();
const auth=createEmployeeAuthHttp(p,{allowActiveEmployees:true}),password='Aione-Test-2026!',temporary='Aione-Test-Temporary-2026!';
await auth.service.resetPassword({personId:e.memberId,temporaryPassword:temporary,actor:'local-acceptance-only'});
const activation=await auth.service.login({account:e.memberId,password:temporary,address:'local-acceptance-seed'});
await auth.service.changePassword(activation.token,{currentPassword:temporary,newPassword:password});
const root=fileURLToPath(new URL('../../',import.meta.url)),evidence=fileURLToPath(new URL('../preview-evidence/local-acceptance/',import.meta.url));
await mkdir(evidence,{recursive:true});
await writeFile(evidence+'discovery.csv','\uFEFF商品链接,分享文字\r\nhttps://item.rakuten.co.jp/cubsoft/y-phq/,乐天候选验收链接\r\nhttps://detail.1688.com/offer/99002612099901.html,1688候选验收链接\r\n');
await writeFile(evidence+'discovery.txt','https://item.rakuten.co.jp/cubsoft/y-phq/\nhttps://detail.1688.com/offer/99002612099901.html\n');
const app=express();
app.use((req,res,next)=>{
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return res.status(403).json({error:'Local acceptance host only'});
  res.set('Cache-Control','no-store');
  // Only the local harness maps a verified loopback browser Origin. Runtime guard is unchanged.
  if([base,'http://localhost:'+port].includes(req.headers.origin))req.headers.origin=formal;
  if(req.path==='/api/v1/devices/start'){
    const json=res.json.bind(res);res.json=value=>json(value?.verification_uri?{...value,verification_uri:value.verification_uri.replace(formal,base)}:value);
  }
  next();
});
installRequestBodyParsers(app);
app.use(createEmployeeDeviceGateway(p,auth.service,{origin:formal}));
app.use('/api/v1/auth',auth.router);
app.use('/api',(_req,res)=>res.status(404).json({error:'This isolated harness exposes discovery and employee authentication only. ERP is not connected.'}));
app.get('/__acceptance/status',(_req,res)=>res.json({isolated:true,database:'aione_activation_test',schema,account:e.memberId,production:false,pid:process.pid}));
app.get('/acceptance-samples/:file',(req,res)=>{
  if(!['discovery.csv','discovery.txt'].includes(req.params.file))return res.sendStatus(404);
  res.download(evidence+req.params.file,req.params.file,{dotfiles:'allow'});
});
app.get('/',(_req,res)=>res.redirect('/preview/workspace-v11/index.html#/product-home?view=discovery'));
app.get('/device-authorization.html',async(_req,res)=>{
  const html=await readFile(root+'device-authorization.html','utf8');
  res.type('html').send(html.replace('<head>','<head><script>window.AIONE_API_BASE_URL='+JSON.stringify(base)+';</script>'));
});
app.use(['/backend','/browser-extension'],(_req,res)=>res.sendStatus(404));
app.use(express.static(root));
app.use((_req,res)=>res.status(404).json({error:'Not available in isolated acceptance'}));
app.use((err,_req,res,_next)=>res.status(err.status||500).json({error:err.status?err.message:'Isolated acceptance request failed'}));
const server=app.listen(port,'127.0.0.1');await once(server,'listening');
// Keep the synthetic employee snapshot current; never connect to or sync ERP.
const freshness=setInterval(()=>f.sync().catch(e=>console.error('Synthetic snapshot refresh failed:',e.message)),60000);
const state={url:base+'/preview/workspace-v11/index.html#/product-home?view=discovery',account:e.memberId,password,pid:process.pid,schema,database:'aione_activation_test',samples:[base+'/acceptance-samples/discovery.csv',base+'/acceptance-samples/discovery.txt']};
await writeFile(evidence+'server.json',JSON.stringify(state,null,2));console.log(JSON.stringify(state));
async function stop(){clearInterval(freshness);server.closeAllConnections();await new Promise(r=>server.close(r));await p.end();process.exit(0);}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
