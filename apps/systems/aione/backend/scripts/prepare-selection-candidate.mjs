// One-shot bootstrap of an empty, separate acceptance database. Never migrate aione.
import pg from 'pg';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const database='aione_selection_candidate', role=database;
const host=process.env.INSTANCE_UNIX_SOCKET;
if(!host?.startsWith('/cloudsql/miwa-aione:asia-northeast1:'))throw Error('Unexpected Cloud SQL target');
const password=process.env.CANDIDATE_PASSWORD;
if(!/^[A-Za-z0-9_-]{60}aA1!$/.test(password||''))throw Error('Candidate secret must meet the Cloud SQL password policy');
// Read-only capability audit verified this existing account already has CREATEDB
// and CREATEROLE. Do not reset postgres or grant it any new production rights.
const admin=new pg.Pool({host,database:'postgres',user:'aione_app',password:process.env.DB_PASS,max:1});
const source=new pg.Pool({host,database:'aione',user:'aione_app',password:process.env.DB_PASS,max:1,options:'-c default_transaction_read_only=on'});
let candidate;
try{
 const exists=(await admin.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[role])).rowCount;
 if(!exists)await admin.query(`CREATE ROLE ${role} LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`);
 if(!(await admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[database])).rowCount)await admin.query(`CREATE DATABASE ${database}`);
 if((await admin.query('SELECT pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=$1',[database])).rows[0]?.owner!=='aione_app')throw Error('Unexpected candidate database owner');
 const privileges=(await admin.query('SELECT rolsuper,rolcreatedb,rolcreaterole,rolreplication FROM pg_roles WHERE rolname=$1',[role])).rows[0];
 if(Object.values(privileges).some(Boolean))throw Error('Candidate role is privileged');
 const productionAccess=(await source.query("SELECT has_database_privilege($1,'aione','CREATE') AS create_objects,has_table_privilege($1,'public.product_opportunities','SELECT,INSERT,UPDATE,DELETE') AS business_data,has_table_privilege($1,'public.aione_auth_credentials','SELECT,INSERT,UPDATE,DELETE') AS credentials",[role])).rows[0];
 if(Object.values(productionAccess).some(Boolean))throw Error('Candidate role has production privileges');
 const setup=new pg.Pool({host,database,user:'aione_app',password:process.env.DB_PASS,max:1});
 try{await setup.query(`GRANT USAGE,CREATE ON SCHEMA public TO ${role}`);}finally{await setup.end();}
 candidate=new pg.Pool({host,database,user:role,password,max:1});
 const target=(await candidate.query('SELECT current_database() AS db,current_user AS role')).rows[0];
 if(target.db!==database||target.role!==role)throw Error('Isolation mismatch');
 await candidate.query(`CREATE TABLE IF NOT EXISTS product_opportunities(id TEXT PRIMARY KEY,source_platform TEXT NOT NULL,title TEXT NOT NULL,source_url TEXT,owner_person_id TEXT,created_by_person_id TEXT,record_version INT NOT NULL DEFAULT 1,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),archived_at TIMESTAMPTZ);
 CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY,display_name TEXT);
 CREATE TABLE IF NOT EXISTS work_items(id TEXT PRIMARY KEY,title TEXT NOT NULL,work_type TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',owner_person_id TEXT,created_by_person_id TEXT,related_object_type TEXT,related_object_id TEXT,metadata JSONB NOT NULL DEFAULT '{}',created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),responsible_person_id TEXT,assigned_by_person_id TEXT,completed_at TIMESTAMPTZ);
 CREATE TABLE IF NOT EXISTS work_evidence(id TEXT PRIMARY KEY,person_id TEXT,related_object_type TEXT,related_object_id TEXT,evidence_type TEXT NOT NULL,action_code TEXT,happened_at TIMESTAMPTZ NOT NULL DEFAULT now(),result_code TEXT,summary TEXT,payload JSONB NOT NULL DEFAULT '{}',created_at TIMESTAMPTZ NOT NULL DEFAULT now(),work_item_id TEXT);`);
 for(const name of ['0200_selection_workspace','0201_selection_pool','0202_employee_master_cache','0203_selection_upload_transport','0204_selection_provenance','0205_selection_product_files'])await candidate.query(await readFile(fileURLToPath(new URL('../../../../../data-code/migrations/'+name+'.sql',import.meta.url)),'utf8'));
 const snapshot=(await source.query("SELECT value FROM selection_workspace_config WHERE key='erp'")).rows[0]?.value;
 if(!snapshot?.settings||!snapshot?.rules)throw Error('Reviewed parameters not available');
 await candidate.query("INSERT INTO selection_workspace_config(key,value) VALUES('erp',$1) ON CONFLICT(key) DO NOTHING",[snapshot]);
 const counts=(await candidate.query('SELECT count(*)::int AS records FROM product_opportunities')).rows[0];
 console.log(JSON.stringify({database,role,privileges,productionAccess,records:counts.records,sourceReadOnly:true,credentialsCopied:false,erpWrites:false}));
}finally{await candidate?.end();await source.end();await admin.end();}
