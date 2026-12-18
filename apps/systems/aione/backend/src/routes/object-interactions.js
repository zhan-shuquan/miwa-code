import {Router} from 'express';
import {randomUUID} from 'node:crypto';
// Adapter supplies live object authorization. Reactions and messages are shared storage.
export function createObjectInteractions({pool,tx,person,load,recipients,objectType}) {
 const router=Router({mergeParams:true});
 const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
 const run=fn=>async(req,res,next)=>{try{if(!person(req))fail('请登录',401);await fn(req,res);}catch(e){next(e);}};
 router.get('/',run(async(req,res)=>{
  await load(req,pool,req.params.id);
  const reactions=await pool.query('SELECT reaction_type,person_id FROM public.object_reactions WHERE object_type=$1 AND object_id=$2 AND removed_at IS NULL',[objectType,req.params.id]);
  const messages=await pool.query('SELECT id,person_id,kind,body,parent_id,recipients,created_at FROM public.object_messages WHERE object_type=$1 AND object_id=$2 ORDER BY created_at DESC,id DESC LIMIT 500',[objectType,req.params.id]);
  res.set('Cache-Control','no-store').json({reactions:reactions.rows,messages:messages.rows.reverse(),people:await recipients(req)});
 }));
 router.put('/reactions/:kind',run(async(req,res)=>{
  if(!req.body||typeof req.body!=='object')fail('请提交JSON对象');
  const kind=req.params.kind;if(!['like','follow','favorite'].includes(kind)||typeof req.body.active!=='boolean')fail('无效互动');
  await tx(async c=>{await load(req,c,req.params.id,true);
   await c.query(`INSERT INTO public.object_reactions(id,object_type,object_id,person_id,reaction_type,removed_at)
    VALUES($1,$2,$3,$4,$5,CASE WHEN $6 THEN NULL ELSE now() END)
    ON CONFLICT(object_type,object_id,person_id,reaction_type) DO UPDATE SET removed_at=EXCLUDED.removed_at,created_at=CASE WHEN object_reactions.removed_at IS NOT NULL AND EXCLUDED.removed_at IS NULL THEN now() ELSE object_reactions.created_at END`,
    [randomUUID(),objectType,req.params.id,person(req),kind,req.body.active]);
  });res.json({active:req.body.active});
 }));
 router.post('/messages',run(async(req,res)=>{
  if(!req.body||typeof req.body!=='object')fail('请提交JSON对象');
  const {kind,body='',parentId=null,requestId}=req.body;
  if(!['comment','share'].includes(kind)||typeof body!=='string'||body.length>4000||(!body.trim()&&kind==='comment')||! /^[a-f0-9-]{36}$/i.test(requestId||''))fail('请填写有效内容');
  if(parentId!==null&&typeof parentId!=='string')fail('回复对象格式无效');
  if(req.body.recipients!==undefined&&!Array.isArray(req.body.recipients))fail('收件人格式无效');
  const targets=[...new Set(req.body.recipients||[])];if(targets.length>20||targets.some(v=>typeof v!=='string'))fail('收件人无效');
  const id=objectType+':'+req.params.id+':'+person(req)+':'+requestId;
  await tx(async c=>{
   await load(req,c,req.params.id,true);
   const valid=await recipients(req,c);if(targets.some(id=>!valid.some(p=>p.id===id)))fail('收件人没有此对象的访问权限',403);
   
   if(parentId){const p=await c.query("SELECT id,person_id FROM public.object_messages WHERE id=$1 AND object_type=$2 AND object_id=$3 AND kind='comment'",[parentId,objectType,req.params.id]);if(!p.rows.length)fail('回复对象不存在');}
   if(kind==='share'&&!targets.length)fail('请选择分享对象');
   const prior=await c.query('SELECT * FROM public.object_messages WHERE id=$1',[id]);
   if(prior.rows.length){const p=prior.rows[0];if(p.kind!==kind||p.body!==body.trim()||p.parent_id!==parentId||JSON.stringify(p.recipients)!==JSON.stringify(targets))fail('重复请求内容不一致',409);return;}
   await c.query('INSERT INTO public.object_messages(id,object_type,object_id,person_id,kind,body,parent_id,recipients) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,objectType,req.params.id,person(req),kind,body.trim(),parentId,targets]);
  });res.status(201).json({id});
 }));
 return router;
}
