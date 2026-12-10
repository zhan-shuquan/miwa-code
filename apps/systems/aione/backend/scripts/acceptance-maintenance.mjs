// Candidate-only operational checks. No production connection fallback.
import {selectionCandidatePool} from '../src/services/selection-candidate-pool.js';
import {requestProductFiles} from '../src/services/selection-product-files.js';
if(process.env.AIONE_ACCEPTANCE_ONLY!=='true')throw Error('Acceptance opt-in required');
for(const key of ['DATABASE_URL','DB_PASS','DB_PASSWORD','PGPASSWORD','DB_NAME','DB_USER'])if(process.env[key])throw Error('Non-candidate configuration rejected');
const [operation,id]=process.argv.slice(2);
if(!['audit','retry-files'].includes(operation))throw Error('Unsupported maintenance operation');
if(!/^selection:[a-f0-9-]{36}$/.test(id||''))throw Error('Explicit selection record required');
const pool=selectionCandidatePool();
if(!pool)throw Error('Candidate pool required');
const c=await pool.connect();
try{
 await c.query('BEGIN');
 const {rows:[identity]}=await c.query('SELECT current_database() AS db,current_user AS role');
 if(identity.db!=='aione_selection_candidate'||identity.role!=='aione_selection_candidate')throw Error('Database isolation mismatch');
 const {rows:[record]}=await c.query('SELECT * FROM product_opportunities WHERE id=$1 FOR UPDATE',[id]);
 if(!record)throw Error('Candidate record not found');
 let retry;
 if(operation==='retry-files'){
  if(record.selection_workspace.status!=='submitted'||record.selection_workspace.fileSync?.status!=='failed')throw Error('Only failed files of a submitted record can be retried');
  retry=await requestProductFiles(c,record,'system:acceptance-maintenance');
  await c.query("INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail) VALUES($1,'system:acceptance-maintenance','retry-files',$2,$3)",[id,record.record_version,JSON.stringify({commandId:retry?.id})]);
 }
 const jobs=(await c.query('SELECT status FROM selection_erp_jobs WHERE selection_id=$1 ORDER BY created_at DESC',[id])).rows;
 await c.query('COMMIT');
 console.log(JSON.stringify({identity,selectionNo:record.selection_no,version:record.record_version,status:record.selection_workspace.status,erpStatus:jobs[0]?.status,fileState:record.selection_workspace.fileSync?.state,retry}));
}catch(error){await c.query('ROLLBACK');throw error;}
finally{c.release();await pool.end();}
