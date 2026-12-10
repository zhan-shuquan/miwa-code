import {Router} from 'express';
import {sessionCookie} from './employee-auth.js';
import {createSelectionWorkspaceRouter} from '../routes/selection-workspace.js';

// Browser identity is checked in the established authentication store. Business
// data goes only to the separately configured acceptance database.
/**
 * @param {import('pg').Pool} pool
 * @param {{session: Function}} auth
 * @param {{origin?:string,origins?:string[],expectedDatabase?:string,expectedRole?:string,expectedSchema?:string,costUrl?:string,enableIsolatedFinalization?:boolean}} options
 */
export function createSelectionCandidate(pool, auth, {
  origin='https://aione.miwa-happyhouse.com',
  origins,
  expectedDatabase='aione_selection_candidate', expectedRole='aione_selection_candidate',
  expectedSchema='public', costUrl, enableIsolatedFinalization=false,
}={}) {
  if(!auth?.session)throw Error('Canonical employee session service required');
  if(costUrl&&!/^http:\/\/127\.0\.0\.1:\d+$/.test(costUrl))throw Error('Candidate rule runner must be loopback only');
  const router=Router();
  const allowedOrigins=new Set(origins||[origin]);
  router.use(async(req,res,next)=>{
    res.set('Cache-Control','no-store');
    try {
      const session=await auth.session(sessionCookie(req.headers.cookie));
      if(!session || session.purpose!=='business')return res.status(401).json({error:'请使用本人AIONE账号登录'});
      if(session.identity?.personId!=='86000')return res.status(403).json({error:'本轮候选验收仅向86000开放'});
      if((req.get('origin')&&!allowedOrigins.has(req.get('origin')))||(!['GET','HEAD'].includes(req.method)&&(!allowedOrigins.has(req.get('origin'))||req.get('x-aione-request')!=='1')))return res.status(403).json({error:'请求来源校验失败'});
      const {rows:[target]}=await pool.query('SELECT current_database() AS db,current_user AS role,current_schema() AS schema');
      if(target.db!==expectedDatabase||target.role!==expectedRole||target.schema!==expectedSchema)throw Error('Candidate database isolation mismatch');
      req.aioneIdentity=session.identity;
      // Only public employee identifiers are projected. Never copy passwords,
      // sessions, authorization tokens, or production business rows.
      const e=session.employee;
      const projection={memberId:'86000',employeeId:e.employeeId||'86000',name:e.name,status:'Active',prefix:e.prefix||'qat',version:'candidate-session',businessPermissions:{research:true,collect:true,assign:false,manage:false,manageGrants:false}};
      const c=await pool.connect();
      try {await c.query('BEGIN');await c.query("INSERT INTO people(id,display_name) VALUES('86000',$1) ON CONFLICT(id) DO UPDATE SET display_name=EXCLUDED.display_name",[e.name]);
        for(const [key,value] of [['erp-employees',{receivedAt:new Date().toISOString(),capturedAt:new Date().toISOString(),employees:[projection]}],['pool-grants',{'86000':projection.businessPermissions}]])await c.query('INSERT INTO selection_workspace_config(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value',[key,value]);
        await c.query('COMMIT');
      }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
      next();
    }catch(error){res.status(error.status||503).json({error:error.status?error.message:'候选验收服务尚未就绪，未写入正式业务数据'});}
  });
  router.get('/mode',(_req,res)=>res.json({enabled:true,candidate:true,storage:'isolated',erpWrites:false,isolatedFinalization:enableIsolatedFinalization}));
  router.use((req,res,next)=>{
    const p=req.path,m=req.method;
    const read=m==='GET'&&(/^\/(bootstrap|records|export)$/.test(p)||/^\/records\/[^/]+(?:\/assets\/[^/]+|\/package|\/sample-image-index)?$/.test(p));
    const create=m==='POST'&&['/records','/sku-file','/calculate','/sku-pricing','/identify','/import'].includes(p);
    const draft=m==='PATCH'&&/^\/records\/[^/]+$/.test(p);
    const assets=['POST','PUT','DELETE'].includes(m)&&/^\/records\/[^/]+\/assets(?:\/[^/]+)?$/.test(p);
    const batch=m==='POST'&&p==='/batch'&&['edit','archive','restore',...(enableIsolatedFinalization?['confirm','submit']:[])].includes(req.body?.action);
    const confirmation=enableIsolatedFinalization&&m==='POST'&&p==='/confirmation-check';
    const retry=enableIsolatedFinalization&&m==='POST'&&/^\/jobs\/[^/]+\/retry$/.test(p);
    const preferences=m==='PUT'&&p==='/preferences';
    const assessment=m==='PUT'&&/^\/records\/[^/]+\/assessments$/.test(p);
    const poolRead=m==='GET'&&/^\/pool\/(bootstrap|records|export|records\/[^/]+(?:\/assets\/[^/]+)?)$/.test(p);
    const poolWrite=m==='POST'&&(['/pool/preflight','/pool/collect'].includes(p)||(p==='/pool/action'&&['claim','return','abandon','archive'].includes(req.body?.action)));
    const reports=m==='POST'&&/^\/records\/[^/]+\/(market-report|sample-report|sample-logistics)$/.test(p);
    const upload=(m==='POST'&&p==='/upload-transport')||(m==='PUT'&&/^\/upload-transport\/[^/]+\/\d+$/.test(p))||(m==='DELETE'&&/^\/upload-transport\/[^/]+$/.test(p));
    if(!read&&!create&&!draft&&!assets&&!batch&&!confirmation&&!retry&&!assessment&&!preferences&&!poolRead&&!poolWrite&&!reports&&!upload)return res.status(403).json({error:'候选未开放此操作或连接器及人员权限修改'});
    if(assets&&req.body?.sourceUrl)return res.status(403).json({error:'候选不开放外部图片抓取，请上传文件'});
    next();
  });
  router.use(createSelectionWorkspaceRouter(pool,{costUrl,allowRemoteFetch:false,allowReportSync:false,formalItemIntake:enableIsolatedFinalization}));
  router.use((error,_req,res,_next)=>res.status(error.statusCode||error.status||400).json({error:error.statusCode||error.status?error.message:'候选资料操作失败'}));
  return router;
}
