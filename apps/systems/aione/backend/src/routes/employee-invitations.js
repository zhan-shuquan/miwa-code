import {Router} from 'express';
import {createEmployeeInvitationDelivery} from '../services/employee-invitation-delivery.js';
export function createEmployeeInvitationsRouter(pool,{adminIds=[],memberIds=[],allowActiveEmployees=false,mailer}) {
  const router=Router(),admins=new Set(adminIds),service=createEmployeeInvitationDelivery(pool,{memberIds,allowActiveEmployees,mailer});
  const allowed=req=>req.aioneIdentity?.identitySource==='canonical_database'&&admins.has(req.aioneIdentity.personId);
  router.get('/capabilities',(req,res)=>{res.set('Cache-Control','no-store');res.json({manageInvitations:allowed(req)});});
  router.use((req,res,next)=>{res.set('Cache-Control','no-store');if(!allowed(req))return res.status(403).json({message:'仅平台账号管理员可以发送员工邀请'});next();});
  const run=fn=>async(req,res)=>{try{res.json(await fn(req));}catch(e){res.status(e.status||503).json({message:e.status?e.message:'邀请服务暂不可用，请稍后刷新'});}};
  router.get('/',run(()=>service.list()));
  router.post('/send',run(req=>service.send(req.body||{},req.aioneIdentity.personId)));
  return router;
}
