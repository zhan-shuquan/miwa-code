import {timingSafeEqual} from 'node:crypto';
export const CANDIDATE_DB='aione_work_candidate';
export const CANDIDATE_CONNECTION='miwa-aione:asia-northeast1:aione-work-candidate';
export function assertWorkCandidateDatabase(context,env=process.env) {
  if(!assertWorkCandidateConfig(env))return;
  if(context?.database!==CANDIDATE_DB||context?.db_user!==CANDIDATE_DB)throw Error('Connected database is not the isolated candidate');
}
export function assertWorkCandidateConfig(env=process.env) {
  const dedicated=env.K_SERVICE==='aione-work-candidate'||env.CLOUD_RUN_JOB==='aione-work-candidate-preflight';
  if(!dedicated&&!env.AIONE_WORK_CANDIDATE)return false;
  if(env.AIONE_WORK_CANDIDATE!=='true'||!dedicated||env.DATABASE_URL||env.DB_HOST||env.INSTANCE_UNIX_SOCKET||env.DB_PORT||env.DB_NAME!==CANDIDATE_DB||env.DB_USER!==CANDIDATE_DB||env.AIONE_CANDIDATE_SQL_CONNECTION!==CANDIDATE_CONNECTION||env.AIONE_WORK_ATTACHMENT_BUCKET!=='miwa-aione-work-candidate-attachments'||env.AIONE_EMPLOYEE_AUTH_ENABLED!=='true'||env.AIONE_ALLOW_PREVIEW_ACTOR!=='false'||env.AIONE_ALLOW_SYSTEM_WRITES!=='false'||(env.AIONE_CANDIDATE_ACCESS_TOKEN||'').length<32||!Number.isFinite(Date.parse(env.AIONE_CANDIDATE_ACCESS_EXPIRES||'')))throw Error('Invalid isolated work candidate configuration');
  for(const key of ['AIONE_CONNECTOR_TOKEN','ERP_COST_URL','AIONE_SELECTION_CANDIDATE_DATABASE_URL','AIONE_EMPLOYEE_AUTH_PRIVATE_KEY'])if(env[key])throw Error('Production integration is forbidden in isolated candidate');
  return true;
}
export async function createWorkCandidatePool(Pool,env=process.env,loadConnector=()=>import('@google-cloud/cloud-sql-connector')) {
  if(!assertWorkCandidateConfig(env))return null;
  const {Connector}=await loadConnector();
  const connector=new Connector();
  try {
    // Never use Cloud Run's public-IP socket proxy or fall back to another host.
    const options=await connector.getOptions({instanceConnectionName:CANDIDATE_CONNECTION,ipType:'PRIVATE'});
    const pool=new Pool({...options,user:CANDIDATE_DB,password:env.DB_PASS,database:CANDIDATE_DB,max:2,application_name:'aione-work-candidate'});
    const end=pool.end.bind(pool);
    pool.end=(callback)=>callback?end(error=>{connector.close();callback(error);}):Promise.resolve().then(()=>end()).finally(()=>connector.close());
    return pool;
  }catch(error){connector.close();throw error;}
}
export function workCandidateBoundary(req,res,next,env=process.env) {
  if(!assertWorkCandidateConfig(env))return next();
  res.set('Cache-Control','no-store');
  res.set('X-AIONE-Isolation','work-candidate-v1');
  if(req.path==='/health')return next(); // Cloud Run IAM still required.
  const a=Buffer.from(String(req.get('x-aione-work-candidate-access')||'')),b=Buffer.from(env.AIONE_CANDIDATE_ACCESS_TOKEN);
  if(Date.parse(env.AIONE_CANDIDATE_ACCESS_EXPIRES)<=Date.now()||a.length!==b.length||!timingSafeEqual(a,b))return res.status(403).json({error:'candidate_access_denied'});
  // Reuse the verified Google login handler; binding/admin endpoints remain denied.
  if(req.path==='/api/v1/auth/google' && req.method==='POST')return next();
  // No ERP, outbound integration, invitations, admin, AI or alternate candidate routes.
  if(!/^\/api\/v1\/(?:auth\/(?:login|logout|session|profile|change-password)|me(?:\/[^?]*)?|work-home(?:\/[^?]*)?|work-items(?:\/[^?]*)?|work-evidence|work-sessions|work-statistics|results|business-homes|business-projects)$/.test(req.path))return res.status(403).json({error:'candidate_route_denied'});
  next(); // Existing server-side employee auth and object authorization still apply.
}
