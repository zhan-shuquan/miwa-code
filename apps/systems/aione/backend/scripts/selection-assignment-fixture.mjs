import {workStatisticsFixture} from './work-statistics-fixture.mjs';
import {readFile} from 'node:fs/promises';
import express from 'express';
import {BINDINGS} from '../src/services/selection-workspace-contract.js';
import {createSelectionWorkspaceRouter} from '../src/routes/selection-workspace.js';
export async function selectionAssignmentFixture({connectorToken,richPreview=false,purchasePreset=false,collaboration=false}={}){
  const f=await workStatisticsFixture(),connect=f.pool.connect;
  const scoped={connect:async()=>{const c=await connect();await c.query('SET search_path TO '+f.schema);return c;},query:async(...args)=>{const c=await scoped.connect();try{return await c.query(...args);}finally{c.release();}}};
  await scoped.query(`CREATE TABLE people(id text PRIMARY KEY,display_name text);
    INSERT INTO people VALUES('86000','测试管理者86000'),('86001','测试员工86001'),('86002','测试员工86002'),('86006','测试禁用员工');
    ALTER TABLE product_opportunities ADD COLUMN source_platform text DEFAULT '1688',ADD COLUMN source_url text,
      ADD COLUMN owner_person_id text,ADD COLUMN created_by_person_id text,ADD COLUMN record_version integer DEFAULT 1,
      ADD COLUMN created_at timestamptz DEFAULT now(),ADD COLUMN updated_at timestamptz DEFAULT now(),ADD COLUMN archived_at timestamptz;`);
  for(const name of ['0200_selection_workspace','0201_selection_pool','0202_employee_master_cache','0203_selection_upload_transport','0204_selection_provenance','0205_selection_product_files'])
    await scoped.query(await readFile(new URL('../../../../../data-code/migrations/'+name+'.sql',import.meta.url),'utf8'));
  await scoped.query('DROP TABLE object_reactions');
  const eventsMigration=await readFile(new URL('../../../../../data-code/migrations/0030_events_knowledge_ai.sql',import.meta.url),'utf8');
  await scoped.query(eventsMigration.match(/CREATE TABLE IF NOT EXISTS public\.business_events[\s\S]*?\n\);/)[0]);
  // Existing discovery linkage contract (0210 + 0215), scoped to this disposable fixture.
  await scoped.query('CREATE TABLE discovery_selection_links(record_id TEXT PRIMARY KEY REFERENCES discovery_records(id),selection_id TEXT NOT NULL REFERENCES product_opportunities(id),purchase_key TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  for(const name of ['0060_object_reactions','0216_object_messages'])await scoped.query(await readFile(new URL('../../../../../data-code/migrations/'+name+'.sql',import.meta.url),'utf8'));
  const people=['86000' ,'86001','86002','86006'].map(id=>({memberId:id,name:'合成员工'+id,employeeId:'SYNTHETIC-'+id,status:id==='86006'?'Left':'Active',prefix:'test'+id}));
  const snapshot={fields:[{id:'item_name',label:'商品简称',type:'Data'},{id:'item_group',label:'商品分类',type:'Link'}],categories:[],brands:[],settings:{logistics:[],fees:[],exchanges:[],platforms:[]},rules:{sha256:'synthetic'},version:'synthetic',selectionChannels:[],capturedAt:new Date().toISOString(),receivedAt:new Date().toISOString(),catalog:[]};
  if(richPreview){
    // Full existing field contract, synthetic values only; never reduce the actual workspace to two fields.
    const labels={item_code:'商品货号',item_name:'商品简称',item_group:'商品分类',brand:'品牌',stock_uom:'单位'};
    snapshot.fields=Object.entries(BINDINGS).map(([id,[,type]])=>({id,label:labels[id]||id.replace(/^custom_/,'').replace(/^miwa_/,''),type:type==='number'?'Float':type==='textarea'?'Long Text':'Data',options:[]}));
    snapshot.categories=[{name:'合成验收分类',is_group:0}];snapshot.brands=['合成验收品牌'];snapshot.platforms=['Rakuten'];snapshot.uoms=['Nos'];
  }
  for(const [key,value] of Object.entries({'erp':snapshot,'erp-employees':{employees:people,receivedAt:new Date().toISOString()},'pool-grants':{'86000':{research:true,collect:true,assign:true,manage:true},'86001':{research:true,collect:true,...(collaboration?{assign:true}:{})},'86002':{research:true,collect:true},'86006':{}}}))
    await scoped.query('INSERT INTO selection_workspace_config(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=excluded.value',[key,value]);
  if(purchasePreset)await scoped.query("INSERT INTO selection_workspace_config(key,value) VALUES('sample-purchase-responsibility',$1)",[{enabled:true,buyerPersonId:'86001'}]);
  for(let i=1;i<=6;i++)await scoped.query(`INSERT INTO product_opportunities(id,title,selection_no,selection_workspace,created_by_person_id) VALUES($1,$2,$3,$4,'86000')`,['assignment-test-'+i,'隔离验收商品 '+i,'test26121800'+i,{status:'draft',data:{item_name:'隔离验收商品 '+i,sourceUrl:'https://detail.1688.com/offer/999000000'+i+'.html'},pool:{origin:'public',state:'pending'}}]);
  if(richPreview){
    await scoped.query("UPDATE product_opportunities SET archived_at=now() WHERE id='p1'");
    const {default:sharp}=await import('sharp'),{randomUUID,createHash}=await import('node:crypto');
    const names=['皮革护理膏','桌面收纳盒','便携封口机','硅胶隔热垫','伸缩清洁刷','旅行收纳袋'];
  for(let i=1;i<=6;i++){
      const id='assignment-test-'+i,title='【合成验收】'+names[i-1],price=8+i*2.5;
      await scoped.query(`UPDATE product_opportunities SET title=$2,selection_workspace=jsonb_set(jsonb_set(selection_workspace,'{data,item_name}',to_jsonb($2::text)),'{pool}',selection_workspace->'pool'||$3::jsonb),created_at=now()-($4||' hours')::interval WHERE id=$1`,[id,title,JSON.stringify({referencePrice:price,source:{platform:'1688',url:'https://detail.1688.com/offer/999000000'+i+'.html'}}),String(i)]);
      const bytes=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><rect width="480" height="480" fill="#f5f6f3"/><ellipse cx="240" cy="375" rx="140" ry="20" fill="#dce1da"/><rect x="105" y="125" width="270" height="235" rx="${i*5}" fill="${['#abc6b6','#d8c6ad','#b9c9d6'][i%3]}"/><rect x="95" y="108" width="290" height="42" rx="12" fill="#556e62"/><rect x="152" y="205" width="176" height="80" rx="8" fill="white"/><text x="240" y="255" text-anchor="middle" font-family="sans-serif" font-size="25" fill="#365245">SAMPLE ${i}</text><text x="240" y="437" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#657369">SYNTHETIC PREVIEW</text></svg>`)).png().toBuffer();
      await scoped.query('INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),id,'synthetic-'+i+'.png','image/png',bytes,createHash('sha256').update(bytes).digest('hex')]);
    }
    for(const [n,owner,state] of [[7,'86000','claimed'],[8,'86001','assigned'],[9,'86000','claimed']]){
      const data={item_name:'【合成验收】已有责任商品 '+n,sourceUrl:'https://detail.1688.com/offer/999000000'+n+'.html',custom_单个采购价:18.5};
      if(n===8){data.skus=[{id:'synthetic-white',supplierSkuId:'synthetic-white',name:'白色',selected:true,cost:18.5},{id:'synthetic-blue',supplierSkuId:'synthetic-blue',name:'深蓝色',selected:true,cost:20}];data.custom_实际售价=1980;}
      if(n===9)data.item_code='SYNTHETIC-009';
      const ws={status:n===9?'confirmed':'draft',data,pool:{origin:'public',state,referencePrice:18.5,source:{platform:'1688',url:data.sourceUrl},...(state==='assigned'?{assignedBy:'86000',assignedAt:new Date().toISOString()}:{claimedBy:owner,claimedAt:new Date().toISOString()})}};
      // Explicit synthetic responsibility, not a runtime default or employee permission change.
      if(n===8)ws.assessments={sample:{required:false,buyer:'86001'}};
      await scoped.query(`INSERT INTO product_opportunities(id,title,selection_no,selection_workspace,created_by_person_id,owner_person_id) VALUES($1,$2,$3,$4,'86000',$5)`,['assignment-test-'+n,data.item_name,'test26121800'+n,ws,owner]);
      if(n===8){
        await scoped.query('INSERT INTO discovery_records(id,body) VALUES($1,$2)',['synthetic-discovery-8',JSON.stringify({discoverer:'86000',createdAt:new Date().toISOString(),finderId:'86002',sourcedAt:new Date().toISOString(),sources:[{channel:'乐天排行榜',url:'https://example.invalid/synthetic-discovery'}],purchaseSource:{platform:'1688',url:data.sourceUrl}})]);
        await scoped.query('INSERT INTO discovery_selection_links(record_id,selection_id,purchase_key) VALUES($1,$2,$3)',['synthetic-discovery-8','assignment-test-8','1688:9990000008']);
      }
      await scoped.query(`INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256) SELECT $1,$2,filename,content_type,bytes,sha256 FROM selection_workspace_assets WHERE selection_id='assignment-test-1' LIMIT 1`,[randomUUID(),'assignment-test-'+n]);
      const record=(await scoped.query('SELECT * FROM product_opportunities WHERE id=$1',['assignment-test-'+n])).rows[0];const {syncResearchTask}=await import('../src/services/selection-pool-service.js');await syncResearchTask(scoped,record,'86000');
    }
  }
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
