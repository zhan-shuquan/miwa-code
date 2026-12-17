import {Router} from 'express';
import {createEmployeeAuthHttp,sessionCookie} from './employee-auth.js';
import {createEmployeeDeviceGateway} from './employee-device-gateway.js';
import {origin,schema,realtimeAcceptancePool} from '../services/realtime-acceptance-fixture.js';
export async function realtimeAcceptance(candidate){
  const pool=await realtimeAcceptancePool(candidate),auth=createEmployeeAuthHttp(pool,{origins:[origin],allowActiveEmployees:true}),router=Router();
  router.use((req,res,next)=>{
    res.set({'x-aione-isolation':schema,'x-aione-revision':process.env.K_REVISION||'local','Cache-Control':'no-store'});
    if(!/^\/api\/v1\/(?:auth\/(?:session|logout)|discovery\/workspace\/(?:mode|me|events|diagnostics|sources(?:\/[A-Za-z0-9_-]+(?:\/command)?)?))$/.test(req.path))return res.status(403).json({error:'realtime_acceptance_route_only'});
    next();
  });
  router.get('/api/v1/discovery/workspace/diagnostics',async(req,res)=>{
    try{if(!await auth.service.session(sessionCookie(req.get('cookie'))))return res.status(401).json({error:'login_required'});
      const {rows:[r]}=await pool.query('SELECT current_database() AS database,current_user AS role,current_schema() AS schema');
      res.json({...r,revision:process.env.K_REVISION||'local',pool:{max:pool.options.max,total:pool.totalCount,idle:pool.idleCount,waiting:pool.waitingCount}});
    }catch{res.status(503).json({error:'diagnostics_unavailable'});}
  });
  router.use('/api/v1/auth',auth.router);
  router.use(createEmployeeDeviceGateway(pool,auth.service,{origin,acceptance:true}));
  return {router};
}
