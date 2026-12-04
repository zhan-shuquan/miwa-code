import {fileURLToPath} from 'node:url';
import express from 'express';
import {readFile} from 'node:fs/promises';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeInvitationsRouter} from '../src/routes/employee-invitations.js';
const f=await activationFixture();
await f.pool.query(await readFile(new URL('../../../../../data-code/migrations/0209_invitation_delivery.sql',import.meta.url),'utf8'));
const e=await f.add();e.name='隔离测试员工（不会发送真实邮件）';await f.sync();
const admin=await f.add();admin.platformPermissions.manageInvitations=true;await f.sync();
const app=express();app.use(express.json());
app.use((req,res,next)=>{req.aioneIdentity={personId:admin.memberId,identitySource:'canonical_database'};next();});
app.use('/api/v1/employee-invitations',createEmployeeInvitationsRouter(f.pool,{memberIds:[e.memberId],mailer:{ready:true,send:async()=>({id:'isolated-preview-mail'})}}));
app.get('/',(req,res)=>res.type('html').send('<!doctype html><meta charset="utf-8"><title>AIONE邀请隔离预览</title><main id="app-main-host"></main><script type="module">window.AIONE_SELECTION_PREVIEW=true;import {initEmployeeInvitations} from "/js/pages/employee-invitations.js";initEmployeeInvitations(document.querySelector("main"));</script>'));
app.use(express.static(fileURLToPath(new URL('../../',import.meta.url))));
const timer=setInterval(()=>f.sync().catch(()=>{}),30000);
const server=app.listen(8898,'127.0.0.1',()=>console.log('Invitation preview http://127.0.0.1:8898 — synthetic employee, fake mail only'));
process.on('SIGINT',async()=>{clearInterval(timer);server.close();await f.pool.end();process.exit();});


