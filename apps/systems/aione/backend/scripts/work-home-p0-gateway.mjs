// Temporary acceptance gateway, never imported by the production server.
import express from 'express';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {workHomeFixture} from './work-home-p0-fixture.mjs';

const loginPage=landingPath=>`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AIONE 隔离验收</title><body style="font-family:system-ui;max-width:32rem;margin:10vh auto;padding:24px"><h1>AIONE 隔离验收</h1><p>此入口使用独立测试数据，不写入正式环境。请勿填写正式密码。</p><form><label>限时访问凭证 <input name="ticket" type="password" autocomplete="off" required style="display:block;width:100%;padding:12px;box-sizing:border-box"></label><button style="margin-top:16px;padding:12px">进入验收</button></form><p role="status"></p><script>
const form=document.querySelector('form'),status=document.querySelector('[role=status]');
async function enter(ticket){status.textContent='正在验证访问凭证…';try{const r=await fetch('/__gate/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ticket})});if(!r.ok)throw Error('凭证无效或已过期，请使用本次验收入口。');location.replace(${JSON.stringify(landingPath)});}catch(e){status.textContent=e.message;}}
const ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');history.replaceState(null,'','/__gate');if(ticket)enter(ticket);form.onsubmit=e=>{e.preventDefault();enter(new FormData(form).get('ticket'));};
</script></body></html>`;

export async function createGateway({upstream,accounts,expiresAt,port=0,originProvider=()=>[],v11=false}){
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(upstream)||process.env.NODE_ENV==='production')throw Error('Isolated loopback upstream required');
  if(!accounts.length||accounts.some(a=>!a.personId||a.ticket.length<40))throw Error('Explicit preview identities and strong tickets required');
  const app=express(),sessions=new Map();let failedLogins=0;
  app.disable('x-powered-by');
  app.use((req,res,next)=>{res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':v11&&req.path==='/pages/work-home/v11-preview.html'?'SAMEORIGIN':'DENY'});if(Date.now()>=expiresAt)return res.status(410).send('本次隔离验收入口已到期');next();});
  app.use(express.raw({type:()=>true,limit:'2mb'}));
  app.use(async(req,res,next)=>{
    try{
      if(!['GET','HEAD','POST','PATCH'].includes(req.method))return res.sendStatus(405);
      const origins=await originProvider();
      if(!['GET','HEAD'].includes(req.method)&&!origins.includes(req.get('origin')))return res.status(403).json({message:'跨站或无来源写入已拒绝'});
      if(req.path==='/__gate'&&req.method==='GET')return res.type('html').send(loginPage(v11?'/?workHomeV11=1#/work-mine':'/#/work-mine'));
      if(req.path==='/__gate/login'&&req.method==='POST'){
        if(failedLogins>=100)return res.status(429).json({message:'访问验证已暂停'});
        let body;try{body=JSON.parse(req.body.toString());}catch{return res.sendStatus(400);}
        const input=Buffer.from(typeof body.ticket==='string'?body.ticket:'');
        const account=accounts.find(a=>input.length===Buffer.byteLength(a.ticket)&&timingSafeEqual(input,Buffer.from(a.ticket)));
        if(!account){failedLogins++;return res.sendStatus(401);}
        const sid=randomBytes(32).toString('base64url');sessions.set(sid,account.personId);
        res.set('Set-Cookie',`aione_p0_session=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.floor((expiresAt-Date.now())/1000)}${req.get('origin').startsWith('https:')?'; Secure':''}`);
        return res.json({ok:true,isolated:true});
      }
      const sid=req.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('aione_p0_session='))?.slice(17);
      const actor=sessions.get(sid);
      if(!actor){if(req.path==='/')return res.redirect('/__gate');return res.status(401).json({message:'请先通过隔离验收入口登录'});}
      if(v11&&req.path==='/'&&req.query.workHomeV11!=='1')return res.redirect('/?workHomeV11=1#/work-mine');
      // The real App Shell resolves a session on non-loopback hosts. Supply only
      // this gateway's bound synthetic identity; never relax production auth.
      if(req.path==='/api/v1/auth/session'&&req.method==='GET')return res.json({purpose:'business',identity:{personId:actor,subjectId:actor,subjectType:'person',displayName:'隔离验收人员 '+actor,canonicalIdentitySource:'isolated_test',permissions:[]}});
      // Never forward caller-controlled identity, authorization, cookies or host.
      const headers={'x-test-person':actor};if(req.get('content-type'))headers['content-type']=req.get('content-type');
      const response=await fetch(upstream+req.originalUrl,{method:req.method,headers,redirect:'manual',...(['GET','HEAD'].includes(req.method)?{}:{body:req.body})});
      res.status(response.status);if(response.headers.get('content-type'))res.type(response.headers.get('content-type'));
      return res.send(Buffer.from(await response.arrayBuffer()));
    }catch(e){next(e);}
  });
  app.use((_e,_req,res,_next)=>res.status(502).json({message:'隔离服务暂不可用，尚未确认保存，请保留内容重试'}));
  const server=await new Promise(resolve=>{const s=app.listen(port,'127.0.0.1',()=>resolve(s));});
  return {base:`http://127.0.0.1:${server.address().port}`,close:async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const configPath=process.env.WORK_HOME_GATEWAY_CONFIG;if(!configPath)throw Error('WORK_HOME_GATEWAY_CONFIG required');
  const config=JSON.parse(await readFile(configPath,'utf8'));
  const fixture=await workHomeFixture();
  await fixture.pool.query(`INSERT INTO public.work_items(id,title,work_type,status,owner_person_id,created_by_person_id,metadata)
    VALUES('p0-source-a','【隔离样本】AIONE系统建设项目上下文','manual','pending','86000','86000',
    '{"homeId":"business-home","projectId":"p0-isolated-project","projectName":"美和AIONE一体化工作平台（隔离映射，非正式项目记录）","visibility":"private"}');
    UPDATE public.work_items SET metadata='{"homeId":"product-home","visibility":"private"}' WHERE id='w1';`);
  const gateway=await createGateway({...config,v11:true,upstream:fixture.base,originProvider:async()=>JSON.parse(await readFile(configPath,'utf8')).origins});
  await writeFile(configPath+'.runtime.json',JSON.stringify({base:gateway.base,schema:fixture.schema,expiresAt:config.expiresAt}));
  console.log('Protected isolated preview ready at '+gateway.base);
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await gateway.close();await fixture.close();process.exit(0);});
}
