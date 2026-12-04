import {Router} from 'express';
import {createEmployeeInvitationDelivery} from '../services/employee-invitation-delivery.js';
export function createEmployeeInvitationsRouter(pool,{memberIds=[],allowActiveEmployees=false,mailer}) {
  const router=Router(),service=createEmployeeInvitationDelivery(pool,{memberIds,allowActiveEmployees,mailer});
  // Evaluate the authoritative ERP snapshot on every request, including already-open pages.
  const allowed=async req=>{
    if(req.aioneIdentity?.identitySource!=='canonical_database')return false;
    const rows=(await pool.query("SELECT key,value FROM selection_workspace_config WHERE key IN ('erp-employees','connector-health')")).rows;
    const snapshot=rows.find(r=>r.key==='erp-employees')?.value,health=rows.find(r=>r.key==='connector-health')?.value;
    const fresh=value=>Number.isFinite(Date.parse(value))&&Date.now()-Date.parse(value)<180000;
    if(snapshot?.platformPermissionsSchemaVersion!==1 || !fresh(snapshot.receivedAt) || health?.state!=='succeeded' || !fresh(health.lastSuccessAt))return false;
    const matches=snapshot.employees.filter(e=>e.memberId===req.aioneIdentity.personId);
    return matches.length===1 && matches[0].status==='Active' && matches[0].loginEnabled===true && matches[0].platformPermissions?.manageInvitations===true;
  };
  const run=fn=>async(req,res)=>{try{res.json(await fn(req));}catch(e){res.status(e.status||503).json({message:e.status?e.message:'邀请服务暂不可用，请稍后刷新'});}};
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.get('/capabilities',run(async req=>({manageInvitations:await allowed(req)})));
  router.use(async(req,res,next)=>{try{if(!await allowed(req))return res.status(403).json({message:'仅ERP授权的平台账号管理员可以发送员工邀请，请确认权限及同步状态'});next();}catch{res.status(503).json({message:'权限同步暂不可用，请稍后刷新'});}});
  router.get('/',run(()=>service.list()));
  router.post('/send',run(req=>service.send(req.body||{},req.aioneIdentity.personId)));
  return router;
}
