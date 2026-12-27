import express from 'express';
import {readFile,mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {workStatisticsFixture} from './work-statistics-fixture.mjs';

export async function workHomeFixture({port=0}={}){
  const fixture=await workStatisticsFixture();
  process.env.AIONE_WORK_HOME_V11_ENABLED='true';
  const migration=await readFile(new URL('../../../../../data-code/migrations/0030_events_knowledge_ai.sql',import.meta.url),'utf8');
  await fixture.pool.query(migration.slice(migration.indexOf('CREATE TABLE'),migration.indexOf('CREATE TABLE IF NOT EXISTS public.knowledge_routes')));
  await fixture.pool.query("ALTER TABLE public.object_reactions ADD COLUMN metadata jsonb DEFAULT '{}',ADD COLUMN created_at timestamptz DEFAULT now();");
  await fixture.pool.query("ALTER TABLE public.product_opportunities ADD COLUMN owner_person_id text,ADD COLUMN archived_at timestamptz,ADD COLUMN selection_no text; CREATE TABLE public.selection_workspace_events(id text,action text,created_at timestamptz,detail jsonb,selection_id text)");
  const {default:pool}=await import('../db.js');pool.query=fixture.pool.query;pool.connect=fixture.pool.connect;
  const {default:core}=await import('../src/routes/core.js');
  const {setWorkAttachmentTestStorage}=await import('../src/services/work-home-attachment.js');
  const attachments=await mkdtemp(join(tmpdir(),'aione-work-attachments-'));
  setWorkAttachmentTestStorage({
    put:async(key,bytes)=>{const f=join(attachments,key);await mkdir(dirname(f),{recursive:true});await writeFile(f,bytes);},
    get:key=>readFile(join(attachments,key))
  });
  const app=express(),root=fileURLToPath(new URL('../../',import.meta.url));app.use(express.json({limit:'2mb'}));
  const person=req=>req.get('x-test-person')||'p0-isolated-user';
  app.use((req,res,next)=>{res.set('Cache-Control','no-store');req.aioneIdentity={personId:person(req)};next();});
  app.get('/__preview/identity',(req,res)=>res.json({personId:person(req),subjectId:person(req),subjectType:'person',displayName:'P0 隔离验收人员（非真实成果）',canonicalIdentitySource:'isolated_test'}));
  app.get('/api/v1/me',(req,res)=>res.json({personId:person(req),subjectId:person(req),displayName:'P0 隔离验收人员',permissions:[]}));
  app.use('/api/v1',(req,res,next)=>{
    if(/^\/(work-home|work-items|work-evidence|work-sessions|results|people)(?:[/?]|$)/.test(req.path))return core(req,res,next);
    res.status(403).json({message:'此隔离验收只开放工作之家，不连接生产或AI服务'});
  });
  app.get('/',async(_req,res)=>res.type('html').send((await readFile(root+'index.html','utf8')).replace('<head>','<head><script>window.AIONE_SELECTION_PREVIEW=true;</script>')));
  for(const dir of ['js','css','components','pages','assets','fonts','images'])app.use('/'+dir,express.static(root+dir));
  app.use((e,_req,res,_next)=>res.status(e.statusCode||e.status||500).json({message:e.message}));
  const server=await new Promise(resolve=>{const s=app.listen(port,'127.0.0.1',()=>resolve(s));});
  return {...fixture,base:`http://127.0.0.1:${server.address().port}`,close:async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await fixture.close();setWorkAttachmentTestStorage(undefined);await rm(attachments,{recursive:true,force:true});}};
}
if(process.argv.includes('--preview')){
  const fixture=await workHomeFixture({port:8789});
  console.log(`ISOLATED PostgreSQL preview ${fixture.base}/#/work-mine; synthetic identity, no production/AI connection`);
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await fixture.close();process.exit(0);});
}

