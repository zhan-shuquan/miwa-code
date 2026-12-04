import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {hashPassword} from '../src/auth/password-credentials.js';
import {createEmployeeAuthService} from '../src/auth/employee-auth-service.js';
// Imported only by the loopback-only selection preview launcher.
export async function installPlatformPreview(app,pool,accounts,connectionString) {
  if(process.env.NODE_ENV==='production'||!/^postgres:\/\/aione_test:isolated-local-test-only@127\.0\.0\.1:(15432|55432)\/aione_selection$/.test(connectionString))throw Error('Isolated database required');
  await pool.query("ALTER TABLE people ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS status text DEFAULT 'active', ADD COLUMN IF NOT EXISTS archived_at timestamptz, ADD COLUMN IF NOT EXISTS primary_email text");
  for(const migration of ['0206_employee_auth.sql','0207_employee_activation.sql','0208_invitation_email_verification.sql'])await pool.query(await readFile(new URL('../../../../../data-code/migrations/'+migration,import.meta.url),'utf8'));
  const auth=createEmployeeAuthService(pool);
  const profiles=[['86000',true,true],['86004',true,false],['86009',false,false],['no-selection',false,false]];
  const snapshot=(await pool.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0].value;
  const grants=(await pool.query("SELECT value FROM selection_workspace_config WHERE key='pool-grants'")).rows[0].value;
  for(const [id,manager,invite] of profiles){
    accounts[id]={personId:id,subjectId:id,subjectType:'person',displayName:id+'（隔离角色模拟）',manageInvitations:invite};
    snapshot.employees.push({employeeId:'FIXTURE-'+id,memberId:id,name:accounts[id].displayName,status:'Active',prefix:'preview'+id,loginEnabled:true});
    grants[id]=id==='no-selection'?{}:{research:true,collect:true,manage:manager,assign:manager,manageGrants:manager};
    await pool.query('INSERT INTO people(id,display_name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[id,accounts[id].displayName]);
  }
  for(const [key,value] of [['erp-employees',snapshot],['pool-grants',grants]])await pool.query('UPDATE selection_workspace_config SET value=$2 WHERE key=$1',[key,value]);
  for(const [id] of profiles){
    const password=randomBytes(32).toString('hex');
    await pool.query('INSERT INTO aione_auth_credentials(person_id,password_hash,must_change,activated_at) VALUES($1,$2,false,now()) ON CONFLICT(person_id) DO UPDATE SET password_hash=EXCLUDED.password_hash,must_change=false',[id,await hashPassword(password)]);
    // Use the production password verifier and ERP eligibility checks, never forge identitySource.
    accounts[id].authenticate=async()=>{const login=await auth.login({account:id,password,address:'platform-preview-'+id});const session=await auth.session(login.token);if(!session)throw Error('Test authentication failed');return session.identity;};
  }
  // Minimal contract fixture for the existing real /work-home SELECT, not a mock API.
  await pool.query(`ALTER TABLE work_items ADD COLUMN IF NOT EXISTS verifier_person_id text, ADD COLUMN IF NOT EXISTS archived_at timestamptz, ADD COLUMN IF NOT EXISTS priority text DEFAULT 'normal', ADD COLUMN IF NOT EXISTS due_at timestamptz;
    CREATE TABLE IF NOT EXISTS work_item_participants(id text PRIMARY KEY,work_item_id text,person_id text,participant_role text,left_at timestamptz,joined_at timestamptz DEFAULT now());
    CREATE TABLE IF NOT EXISTS object_reactions(id text PRIMARY KEY,object_type text,object_id text,person_id text,reaction_type text,removed_at timestamptz);
    CREATE TABLE IF NOT EXISTS money_events(id text PRIMARY KEY,work_item_id text,direction text,money_type text,currency text,amount numeric,status text);
    CREATE TABLE IF NOT EXISTS work_sessions(id text PRIMARY KEY,work_item_id text,active_seconds bigint);`);
  for(const [id] of profiles)await pool.query(`INSERT INTO work_items(id,title,work_type,status,owner_person_id,responsible_person_id,created_by_person_id,metadata) VALUES($1,$2,'task','pending',$3,$3,$3,'{"visibility":"private"}') ON CONFLICT(id) DO NOTHING`,['platform-preview-'+id,'隔离验收：'+id+'通用协作事项',id]);
  process.env.DATABASE_URL=connectionString;
  const {default:sharedPool}=await import('../db.js');
  sharedPool.options.connectionString=connectionString;
  const {default:coreRouter}=await import('../src/routes/core.js');
  app.get('/api/v1/employee-invitations/capabilities',(req,res)=>req.aioneIdentity?res.json({manageInvitations:req.aioneIdentity.personId==='86000'}):res.sendStatus(401));
  app.use('/api/v1',(req,res,next)=>{
    if(req.method==='GET'&&req.path==='/work-home')return coreRouter(req,res,next);
    next();
  });
}
