import express from 'express';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {workStatisticsFixture} from './work-statistics-fixture.mjs';
const fixture=await workStatisticsFixture();
const {default:pool}=await import('../db.js');
pool.query=fixture.pool.query;pool.connect=fixture.pool.connect;
const {default:core}=await import('../src/routes/core.js');
const app=express(),root=fileURLToPath(new URL('../../',import.meta.url));
app.use((req,res,next)=>{res.set('Cache-Control','no-store');if(req.method!=='GET')return res.status(403).json({error:'Read-only isolated preview'});next();});
app.get('/__preview/identity',(_req,res)=>res.json({personId:'86000',subjectId:'86000',subjectType:'person',displayName:'86000（合成数据隔离预览）'}));
app.use((req,_res,next)=>{req.aioneIdentity={personId:'86000'};next();});
app.get('/api/v1/me',(_req,res)=>res.json({personId:'86000',subjectId:'86000',displayName:'86000（合成数据隔离预览）'}));
app.use('/api/v1',(req,res,next)=>{
 if(/^\/(work-home(?:\/[^/]+\/execution)?|people\/[^/]+\/work-summary)$/.test(req.path))return core(req,res,next);
 res.status(403).json({error:'Only work records and statistics are available in this isolated preview'});
});
app.get('/',async(_req,res)=>{
 const html=await readFile(root+'index.html','utf8');
 res.type('html').send(html.replace('<head>','<head><script>window.AIONE_SELECTION_PREVIEW=true;</script>'));
});
for(const dir of ['js','css','components','pages','assets','fonts','images'])app.use('/'+dir,express.static(root+dir));
app.use((e,_req,res,_next)=>res.status(e.statusCode||500).json({error:e.message}));
const server=app.listen(8778,'127.0.0.1',()=>console.log('READ-ONLY SYNTHETIC PREVIEW http://127.0.0.1:8778/#/work-records; no production connection'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{server.closeAllConnections();server.close();await fixture.close();process.exit(0);});
