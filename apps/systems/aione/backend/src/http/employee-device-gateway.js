import {Router} from 'express';
import {realtimeBusinessSync} from './realtime-business-sync.js';
import {sessionCookie} from './employee-auth.js';
import {createDeviceAuthorization} from '../auth/device-authorization.js';
import {createIntakeStore} from '../services/content-intake-service.mjs';
import {acceptanceOrigins} from '../services/realtime-acceptance-fixture.js';
import {personalDriveSubmissionFolder} from '../services/selection-drive-folder-bindings.js';

// Mount before general browser authentication: only these exact routes accept
// anonymous pairing or device credentials. All other business routes stay gated.
export function createEmployeeDeviceGateway(pool,auth,{origin,acceptance=false}) {
  if(origin!=='https://aione.miwa-happyhouse.com'&&!(acceptance&&process.env.AIONE_ACCEPTANCE_ONLY==='true'&&acceptanceOrigins.includes(origin)))throw Error('Employee mobile gateway requires the formal origin');
  if(!auth)throw Error('Employee authentication is required');
  const router=Router(),devices=createDeviceAuthorization(pool,auth,{origin}),store=createIntakeStore(pool);
  const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
  const body=req=>{if(!req.body||Array.isArray(req.body)||typeof req.body!=='object')fail('请求内容无效');return req.body;};
  const text=(value,max)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail('请求内容无效');return value;};
  const code=req=>{const value=text(body(req).code,43);if(!/^[A-Za-z0-9_-]{43}$/.test(value))fail('授权请求无效');return value;};
  const handle=fn=>async(req,res)=>{res.set('Cache-Control','no-store');try{res.json(await fn(req));}catch(e){res.status(e.status||503).json({error:e.status?e.message:'服务暂时不可用，请稍后重试'});}};
  const trusted=(req,res,next)=>{res.set('Cache-Control','no-store');if(req.get('origin')!==origin||req.get('x-aione-request')!=='1')return res.status(403).json({error:'请从本人授权页面操作'});next();};
  const cookie=req=>sessionCookie(req.headers.cookie);
  // The established discovery workspace reads and operates on the exact store
  // used by mobile and extension intake. No submission-specific object or query.
  const workspace='/api/v1/discovery/workspace';
  const browser=req=>devices.browser(cookie(req));
  router.get(workspace+'/events',realtimeBusinessSync(pool,{authenticate:req=>devices.browser(cookie(req),{receipt:false}),origin}));
  router.get(workspace+'/mode',handle(async()=>({enabled:true,production:true,storage:'canonical'})));
  router.get(workspace+'/me',handle(async req=>{
    const a=await browser(req);return {personId:a.personId,name:a.name,role:a.role,canonical:true,submissionFolder:personalDriveSubmissionFolder(a.personId,a.role)};
  }));
  router.get(workspace+'/sources',handle(async req=>{
    const a=await browser(req);return {records:await store.list(a),deleted:await store.deleted(a)};
  }));
  router.get(workspace+'/sources/:id',handle(async req=>store.detail(await browser(req),req.params.id)));
  router.post(workspace+'/sources',trusted,handle(async req=>{
    const a=await browser(req),b=body(req);
    if(Object.keys(b).some(k=>!['text','requestId'].includes(k)))fail('只接受商品链接和请求编号');
    return store.intake(a,{text:text(b.text,20000)},text(req.get('idempotency-key')||b.requestId,128));
  }));
  router.post(workspace+'/sources/:id/command',trusted,handle(async req=>{
    const a=await browser(req),b=body(req);
    if(!['claim','unclaim','candidate','delete','restore','archive','unarchive'].includes(b.action))fail('此操作不属于商品发现',400);
    return store.command(a,req.params.id,b,text(req.get('idempotency-key'),128));
  }));
  // Cloud Run IAM admits the existing Vercel bridge; never trust arbitrary XFF.
  const address=req=>req.get('x-aione-proxy')==='vercel-wif-v1'?req.get('x-aione-client-address')||req.socket.remoteAddress:req.socket.remoteAddress;
  router.get('/api/v1/devices/status',handle(async()=>{
    const tables=['aione_device_pairings','aione_device_grants','discovery_records','discovery_credentials','aione_auth_credentials'];
    const result=await pool.query('SELECT to_regclass(name) AS relation FROM unnest($1::text[]) AS name',[tables]);
    if(result.rows.some(r=>!r.relation))fail('安装服务尚未就绪',503);
    return {ready:true,release:'employee-mobile-v1'};
  }));
  router.post('/api/v1/devices/start',handle(req=>devices.start(body(req),address(req))));
  router.post('/api/v1/devices/exchange',handle(req=>devices.exchange(body(req).device_code)));
  router.post('/api/v1/devices/info',trusted,handle(req=>devices.info(code(req),cookie(req))));
  router.post('/api/v1/devices/approve',trusted,handle(req=>devices.approve(code(req),cookie(req))));
  router.get('/api/v1/devices',handle(req=>devices.list(cookie(req))));
  router.post('/api/v1/devices/revoke',trusted,handle(req=>devices.revoke(text(body(req).id,36),cookie(req))));
  router.post('/api/v1/discovery/sources',handle(async req=>{
    const token=/^Bearer (dv_[A-Za-z0-9_-]{43})$/.exec(req.get('authorization')||'')?.[1];
    if(!token)fail('请先完成设备授权',401);
    const actor=await devices.authenticate(token),b=body(req);
    if(Object.keys(b).some(k=>!['text','requestId'].includes(k)))fail('只接受分享文本和请求编号');
    const requestId=text(b.requestId,128);
    if(!/^[A-Za-z0-9_-]+$/.test(requestId))fail('请求编号无效');
    return store.intake(actor,{text:text(b.text,20000)},requestId);
  }));
  return router;
}
