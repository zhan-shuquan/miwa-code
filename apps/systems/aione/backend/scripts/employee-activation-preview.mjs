import express from 'express';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {activationFixture} from './activation-test-fixture.mjs';
import {createEmployeeAuthHttp} from '../src/http/employee-auth.js';
import {installRequestBodyParsers} from '../src/http/request-body.js';
const f=await activationFixture(),employee=await f.add();
employee.loginEmailVerified=false;await f.pool.query('DELETE FROM people WHERE id=$1',[employee.memberId]);await f.sync();
const origin='http://127.0.0.1:8897',root=fileURLToPath(new URL('../../',import.meta.url));
const app=express();installRequestBodyParsers(app);
app.use((_req,res,next)=>{res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','X-Frame-Options':'DENY'});next();});
const auth=createEmployeeAuthHttp(f.pool,{origins:[origin],activationEnabled:true,invitationMemberIds:[employee.memberId]});
app.use('/api/v1/auth',auth.router);
let current=await auth.service.issueActivation({personId:employee.memberId,email:employee.loginEmail,actor:'isolated-preview',verifyEmail:true,requestId:randomUUID()});
const shell=content=>`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>员工自主激活｜隔离预览</title><link rel="stylesheet" href="/css/components/preview-auth.css"><main class="aione-preview-auth"><section class="aione-preview-auth__card employee-login-card"><div class="employee-login-brand">AIONE</div><h1>员工自主激活 · 隔离预览</h1><div class="aione-preview-auth__notice">仅本机与合成员工，独立测试数据库。不是86009，不发送真实邮件。请勿使用真实个人密码。</div>${content}<script type="module" src="/preview-company.js"></script></section></main></html>`;
app.get('/',(_req,res)=>res.type('html').send(shell(`<p>模拟收到美和邀请后，员工设置密码并直接登录；无需人工核验邮件。</p><p>测试编号：${employee.memberId}</p><p>测试邮箱：${employee.loginEmail}</p><p><a href="/employee-activation.html#invite=${current.token}">打开员工激活邀请</a></p><p><a href="/login">激活后，使用已有登录界面验证</a></p><p>该测试账号全部业务权限为关闭。邀请只能使用一次。实际Google登录和真实邮件投递未模拟为成功。</p>`)));
app.get('/employee-activation.html',async(_req,res)=>{
  const html=await readFile(root+'/employee-activation.html','utf8');
  res.type('html').send(html.replace('<p data-intro>','<div class="aione-preview-auth__notice">隔离合成员工，仅本机测试。请勿输入真实密码。</div><p data-intro>').replace('href="/" hidden data-login','href="/login" hidden data-login'));
});
app.get('/preview-company.js',(_req,res)=>res.type('js').send(`if(location.hash==='#/company'){const r=await fetch('/api/v1/auth/session');const data=await r.json();document.querySelector('section').textContent=r.ok?'隔离邀请已完成，平台登录会话有效：'+JSON.stringify(data):'未取得登录会话：'+JSON.stringify(data);}`));
app.get('/login',(_req,res)=>res.type('html').send(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>隔离登录验证</title><link rel="stylesheet" href="/css/components/preview-auth.css"><main id="app"></main><script type="module" src="/preview-login.js"></script></html>`));
app.get('/preview-login.js',(_req,res)=>res.type('js').send(`import {resolveEmployeeLogin} from '/js/auth/employee-login.js';const app=document.getElementById('app');try{const identity=await resolveEmployeeLogin();app.textContent='隔离身份已登录：'+identity.personId+'。业务权限没有增加。';}catch(e){app.textContent=e.message;}`));
for(const directory of ['js','css','components','assets'])app.use('/'+directory,express.static(root+'/'+directory,{maxAge:0}));
const timer=setInterval(()=>f.sync().catch(()=>{}),30000); // Synthetic snapshot only.
const server=app.listen({port:8897,host:'127.0.0.1',exclusive:true},()=>console.log('Restricted synthetic preview: '+origin));
server.on('error',async()=>{clearInterval(timer);await f.pool.end();console.error('Preview listener unavailable; stop the existing preview before restarting.');process.exit(1);});
process.on('SIGINT',()=>{clearInterval(timer);server.close(()=>f.pool.end().then(()=>process.exit(0)));});
