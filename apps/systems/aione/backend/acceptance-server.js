// @ts-check
import express from 'express';
import {selectionCandidatePool} from './src/services/selection-candidate-pool.js';
import {acceptanceSession} from './src/auth/acceptance-session.js';
import {employeeAuthOrigins} from './src/auth/trusted-origins.js';
import {createSelectionCandidate} from './src/http/selection-candidate.js';
import {createSelectionCandidateConnector} from './src/http/selection-candidate-connector.js';

// A dedicated deployment of existing services, not a second business model.
if(process.env.AIONE_ACCEPTANCE_ONLY!=='true')throw Error('Acceptance-only opt-in required');
for(const key of ['DATABASE_URL','DB_PASS','DB_PASSWORD','PGPASSWORD','DB_NAME','DB_USER','AIONE_CONNECTOR_TOKEN']){
  if(process.env[key])throw Error('Non-candidate credential rejected: '+key);
}
const pool=selectionCandidatePool();
if(!pool)throw Error('Independent acceptance database required');
const token=process.env.AIONE_SELECTION_CANDIDATE_CONNECTOR_TOKEN;
if(!token||token.length<32)throw Error('Dedicated acceptance connector credential required');
const app=express();
app.disable('x-powered-by');
app.use(express.json({limit:'25mb'}));
app.get('/health',async(_req,res)=>{
  try{
    const {rows:[row]}=await pool.query('SELECT current_database() AS db,current_user AS role');
    if(row.db!=='aione_selection_candidate'||row.role!=='aione_selection_candidate')throw Error('Isolation mismatch');
    res.json({ok:true,environment:'acceptance'});
  }catch{res.status(503).json({ok:false,environment:'acceptance'});}
});
let realtime;
if(process.env.AIONE_REALTIME_ACCEPTANCE_ENABLED==='true'){
  const {realtimeAcceptance}=await import('./src/http/realtime-acceptance.js');
  realtime=await realtimeAcceptance(pool);app.use('/api/realtime-acceptance',realtime.router);
}
if(!realtime){
app.use('/api/v1/selection-candidate',createSelectionCandidate(pool,acceptanceSession(pool),{
  origins:employeeAuthOrigins(process.env.AIONE_AUTH_ORIGINS),
  costUrl:process.env.AIONE_SELECTION_CANDIDATE_COST_URL,enableIsolatedFinalization:true,
}));
app.use('/api/v1/selection-candidate-connector',createSelectionCandidateConnector(pool,{token}));
}
app.use((_req,res)=>res.status(404).json({error:'acceptance_route_not_found'}));
const server=app.listen(Number(process.env.PORT||8080),'0.0.0.0');
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>{pool.end().finally(()=>process.exit(0));}));
