// @ts-check
import {Router} from 'express';
import {timingSafeEqual} from 'node:crypto';
import {createSelectionWorkspaceRouter} from '../routes/selection-workspace.js';

// Separate candidate credential and database. No employee, snapshot, permission,
// discovery or production connector operations are exposed through this route.
/**
 * @param {import('pg').Pool} pool
 * @param {{token?: string, expectedDatabase?: string, expectedRole?: string, expectedSchema?: string}} options
 */
export function createSelectionCandidateConnector(pool,{
  token,expectedDatabase='aione_selection_candidate',expectedRole='aione_selection_candidate',expectedSchema='public',
}={}){
  if(typeof token!=='string'||Buffer.byteLength(token)<32)throw Error('Dedicated candidate connector credential required');
  const router=Router();
  router.use(async(req,res,next)=>{
    res.set('Cache-Control','no-store');
    const supplied=String(req.get('x-aione-connector-token')||'');
    if(Buffer.byteLength(supplied)!==Buffer.byteLength(token)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(token)))return res.status(401).json({error:'candidate_connector_identity_required'});
    const p=req.path;
    const cloudReceipt=/^\/connector\/commands\/cloud-status\/[a-f0-9-]{36}$/i.test(p);
    const post=req.method==='POST'&&(/^\/connector\/(claim|health|commands\/claim)$/.test(p)||/^\/connector\/jobs\/[^/]+\/result$/.test(p)||/^\/connector\/commands\/[^/]+\/(result|heartbeat)$/.test(p)||cloudReceipt);
    const get=req.method==='GET'&&(/^\/connector\/jobs\/[^/]+\/assets\/[^/]+$/.test(p)||/^\/connector\/commands\/[^/]+\/(assets\/[^/]+|sku-images\/\d+)$/.test(p)||p==='/connector/commands/cloud-status/pending');
    if(!post&&!get)return res.status(403).json({error:'candidate_connector_operation_denied'});
    try{
      const {rows:[target]}=await pool.query('SELECT current_database() AS db,current_user AS role,current_schema() AS schema');
      if(target.db!==expectedDatabase||target.role!==expectedRole||target.schema!==expectedSchema)return res.status(503).json({error:'candidate_database_isolation_mismatch'});
      next();
    }catch{res.status(503).json({error:'candidate_database_unavailable'});}
  });
  router.use(createSelectionWorkspaceRouter(pool,{connectorToken:token,allowRemoteFetch:false,allowReportSync:false,formalItemIntake:true}));
  router.use((error,_req,res,_next)=>res.status(error.statusCode||error.status||400).json({error:error.statusCode||error.status?error.message:'candidate_connector_operation_failed'}));
  return router;
}
