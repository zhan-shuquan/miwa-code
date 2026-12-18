import {workStatisticsFixture} from './work-statistics-fixture.mjs';
import {readFile} from 'node:fs/promises';
import express from 'express';
import {createSelectionWorkspaceRouter} from '../src/routes/selection-workspace.js';
export async function selectionAssignmentFixture({connectorToken}={}){
  const f=await workStatisticsFixture(),connect=f.pool.connect;
  const scoped={connect:async()=>{const c=await connect();await c.query('SET search_path TO '+f.schema);return c;},query:async(...args)=>{const c=await scoped.connect();try{return await c.query(...args);}finally{c.release();}}};
  await scoped.query(`CREATE TABLE people(id text PRIMARY KEY,display_name text);
    INSERT INTO people VALUES('86000','测试管理者86000'),('86001','测试员工86001'),('86002','测试员工86002'),('86006','测试禁用员工');
    ALTER TABLE product_opportunities ADD COLUMN source_platform text DEFAULT '1688',ADD COLUMN source_url text,
      ADD COLUMN owner_person_id text,ADD COLUMN created_by_person_id text,ADD COLUMN record_version integer DEFAULT 1,
      ADD COLUMN created_at timestamptz DEFAULT now(),ADD COLUMN updated_at timestamptz DEFAULT now(),ADD COLUMN archived_at timestamptz;`);
  for(const name of ['0200_selection_workspace','0201_selection_pool','0202_employee_master_cache','0203_selection_upload_transport','0204_selection_provenance','0205_selection_product_files'])
    await scoped.query(await readFile(new URL('../../../../../data-code/migrations/'+name+'.sql',import.meta.url),'utf8'));
  const people=['86000','86001','86002','86006'].map(id=>({memberId:id,name:'合成员工'+id,employeeId:'SYNTHETIC-'+id,status:id==='86006'?'Left':'Active',prefix:'test'+id}));
  const snapshot={fields:[{id:'item_name',label:'商品简称',type:'Data'},{id:'item_group',label:'商品分类',type:'Link'}],categories:[],brands:[],settings:{logistics:[],fees:[],exchanges:[],platforms:[]},rules:{sha256:'synthetic'},version:'synthetic',selectionChannels:[],capturedAt:new Date().toISOString(),receivedAt:new Date().toISOString(),catalog:[]};
  for(const [key,value] of Object.entries({'erp':snapshot,'erp-employees':{employees:people,receivedAt:new Date().toISOString()},'pool-grants':{'86000':{research:true,collect:true,assign:true,manage:true},'86001':{research:true,collect:true},'86002':{research:true,collect:true},'86006':{}}}))
    await scoped.query('INSERT INTO selection_workspace_config(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=excluded.value',[key,value]);
  for(let i=1;i<=6;i++)await scoped.query(`INSERT INTO product_opportunities(id,title,selection_no,selection_workspace,created_by_person_id) VALUES($1,$2,$3,$4,'86000')`,['assignment-test-'+i,'隔离验收商品 '+i,'test26121800'+i,{status:'draft',data:{item_name:'隔离验收商品 '+i,sourceUrl:'https://detail.1688.com/offer/999000000'+i+'.html'},pool:{origin:'public',state:'pending'}}]);
  const {default:globalPool}=await import('../db.js');globalPool.query=scoped.query;globalPool.connect=scoped.connect;
  const {default:core}=await import('../src/routes/core.js');
  const app=express();app.use(express.json({limit:'20mb'}));
  app.use((req,res,next)=>{
    const id=req.headers['x-test-person']||req.headers.cookie?.match(/(?:^|; )selection_test_person=(86000|86001|86002)/)?.[1]||'86000';
    if(!people.some(p=>p.memberId===id))return res.status(401).json({error:'Unknown isolated identity'});
    req.aioneIdentity={personId:id,subjectId:id,subjectType:'person',displayName:'合成员工'+id,identitySource:'local_isolated_fixture'};next();
  });
  app.use('/api/v1/selection-workspace',createSelectionWorkspaceRouter(scoped,{allowRemoteFetch:false,allowReportSync:false,formalItemIntake:false,connectorToken}));
  app.use('/api/v1',core);
  app.use((e,_req,res,_next)=>res.status(e.status||e.statusCode||500).json({error:e.message}));
  return {...f,pool:scoped,app};
}
