import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {createSelectionDriveReceiver} from '../src/services/selection-drive-receiver.js';
const host=process.env.INSTANCE_UNIX_SOCKET;
if(host!=='/cloudsql/miwa-aione:asia-northeast1:aione-pg-dev')throw Error('Unexpected Cloud SQL target');
const database='aione_selection_candidate';
const pool=new pg.Pool({host,database,user:database,password:process.env.CANDIDATE_PASSWORD,max:5});
try{
 const target=(await pool.query('SELECT current_database() AS db,current_user AS role')).rows[0];
 if(target.db!==database||target.role!==database)throw Error('Candidate isolation mismatch');
 // Reuse the existing ImportBatch definition, not the historical migration's
 // production business-data normalization or a second import-batch model.
 const migration=await readFile(new URL('../../../../../data-code/migrations/0092_selection_drive_inbox_import.sql',import.meta.url),'utf8');
 const ddl=migration.match(/CREATE TABLE IF NOT EXISTS public\.selection_import_batches \([\s\S]*?\n\);/)?.[0];
 if(!ddl)throw Error('Existing import batch contract missing');await pool.query(ddl);
 const receive=createSelectionDriveReceiver({pool});
 const result=await receive({folderId:'1_hCOozd_Het_7LqMXxHBwdk4ku37JFHs',driveId:'0AIPSFkmR2vB_Uk9PVA',fileIds:process.env.AIONE_CANDIDATE_DRIVE_FILE_IDS?.split(',').filter(Boolean),allowedMembers:['86000']});
 console.log(JSON.stringify({database,erpWrites:false,...result}));
 if(result.imports.some(x=>x.status==='failed'))process.exitCode=1;
}finally{await pool.end();}
