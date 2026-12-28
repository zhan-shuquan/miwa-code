import {randomUUID,createHash} from 'node:crypto';
import {fail} from '../services/selection-workspace-contract.js';
import {uploadPolicy} from '../services/selection-upload-policy.js';
import {requireSelectionErpWrites,requireSelectionErpRecord,selectionErpWritesEnabled,selectionErpPilot} from '../services/selection-erp-write-policy.js';
import {listingStage,nextPollSeconds,commandPayload,commandLabel,recordListingWork,syncListingWork,factRows,listingPilot,listingBlock,claimListingPilot,changeListingPilot,STEPS} from '../services/listing-flow.js';

const uuid=v=>/^[a-f0-9-]{36}$/.test(v||'');
const wrap=fn=>async(req,res,next)=>{try{res.set('Cache-Control','private, no-store');await fn(req,res);}catch(e){next(e);}};
const itemCode=r=>r.selection_workspace?.erpResult?.stage==='item_created'?r.selection_workspace.erpResult.itemCode||r.selection_workspace.data?.item_code:null;
const LEASE="now()+interval '6 minutes'";
// Commands ERP recognises as repeated by id or by content. Everything else is never re-sent after a lost reply.
const SAFE_REPEAT=new Set(['folder_list','image_upload','folder_import']);
const JOB="(SELECT status FROM selection_erp_jobs WHERE selection_id=p.id ORDER BY created_at DESC LIMIT 1) AS erp_job_status";

/** ERP side: the existing connector pulls work and returns facts. */
export function mountListingConnector(router,{pool,tx,integration,putConfig}){
  router.post('/connector/listing/claim',integration,wrap(async(_req,res)=>{
    await putConfig('listing-connection',{lastSeen:new Date().toISOString()});
    const pilot=selectionErpPilot()?.selectionId||null;
    res.json(await tx(async c=>{
      // New ERP products enter the projection here; nothing is created in ERP.
      await c.query(`INSERT INTO listing_flow_state(selection_id,item_code)
        SELECT id,COALESCE(selection_workspace->'erpResult'->>'itemCode',selection_workspace->'data'->>'item_code') FROM product_opportunities
        WHERE archived_at IS NULL AND selection_workspace->'erpResult'->>'stage'='item_created' AND COALESCE(selection_workspace->'erpResult'->>'itemCode',selection_workspace->'data'->>'item_code')<>''
        ON CONFLICT(selection_id) DO NOTHING`);
      const items=(await c.query(`SELECT s.selection_id AS "selectionId",s.item_code AS "itemCode" FROM listing_flow_state s JOIN product_opportunities p ON p.id=s.selection_id
        WHERE s.poll_after<=now() AND p.archived_at IS NULL ORDER BY s.poll_after LIMIT 10 FOR UPDATE OF s SKIP LOCKED`)).rows;
      if(items.length)await c.query("UPDATE listing_flow_state SET poll_after=now()+interval '2 minutes' WHERE selection_id=ANY($1)",[items.map(i=>i.selectionId)]);
      await c.query("UPDATE listing_flow_commands SET status=CASE WHEN kind=ANY($1) THEN 'queued' ELSE 'unknown' END,result=CASE WHEN kind=ANY($1) THEN result ELSE '{\"message\":\"ERP未返回结果，未重复提交；以ERP当前状态为准\"}'::jsonb END,updated_at=now() WHERE status='processing' AND lease_until<now()",[[...SAFE_REPEAT]]);
      const commands=!selectionErpWritesEnabled()?[]:(await c.query(`SELECT id,selection_id,item_code,kind,payload,(file_bytes IS NOT NULL) AS file FROM listing_flow_commands q WHERE status='queued' AND ($1::text IS NULL OR selection_id=$1)
        AND NOT EXISTS(SELECT 1 FROM listing_flow_commands o WHERE o.selection_id=q.selection_id AND (o.status='processing' OR (o.status='queued' AND (o.created_at,o.id)<(q.created_at,q.id))))
        ORDER BY created_at LIMIT 4 FOR UPDATE SKIP LOCKED`,[pilot])).rows;
      for(const j of commands){
        j.leaseToken=randomUUID();
        await c.query(`UPDATE listing_flow_commands SET status='processing',lease_token=$2,lease_until=${LEASE},updated_at=now() WHERE id=$1`,[j.id,j.leaseToken]);
      }
      await c.query('DELETE FROM listing_flow_images WHERE expires_at<=now()');
      const images=(await c.query("SELECT id,item_code,asset_id,sha256 FROM listing_flow_images WHERE status='queued' OR (status='reading' AND lease_until<now()) ORDER BY expires_at LIMIT 12 FOR UPDATE SKIP LOCKED")).rows;
      for(const j of images){
        j.leaseToken=randomUUID();
        await c.query("UPDATE listing_flow_images SET status='reading',lease_token=$2,lease_until=now()+interval '2 minutes' WHERE id=$1",[j.id,j.leaseToken]);
      }
      return {items,commands:commands.map(j=>({id:j.id,selectionId:j.selection_id,itemCode:j.item_code,kind:j.kind,payload:j.payload,file:j.file,leaseToken:j.leaseToken})),
        images:images.map(j=>({id:j.id,itemCode:j.item_code,assetId:j.asset_id,sha256:j.sha256,leaseToken:j.leaseToken}))};
    }));
  }));
  router.post('/connector/listing/state',integration,wrap(async(req,res)=>{
    if(!Array.isArray(req.body.items)||req.body.items.length>20)fail('ERP状态无效');
    for(const row of req.body.items)await tx(async c=>{
      const r=(await c.query(`SELECT p.*,${JOB} FROM product_opportunities p WHERE id=$1 FOR UPDATE`,[row.selectionId])).rows[0];
      if(!r||itemCode(r)!==row.itemCode)return;
      if(row.error){
        await c.query("UPDATE listing_flow_state SET state=COALESCE(state,'{}'::jsonb)||jsonb_build_object('readError',$2::text),poll_after=now()+interval '2 minutes' WHERE selection_id=$1",[r.id,String(row.error).slice(0,1000)]);
        return;
      }
      if(row.state?.itemCode!==row.itemCode||!Array.isArray(row.state.cards)||!Array.isArray(row.state.skus))fail('ERP状态无效');
      const stage=listingStage(r,{state:row.state});
      await c.query("UPDATE listing_flow_state SET state=$2,item_code=$3,received_at=now(),poll_after=now()+make_interval(secs=>$4) WHERE selection_id=$1",[r.id,JSON.stringify(row.state),row.itemCode,nextPollSeconds(stage)]);
      await syncListingWork(c,r,stage,row.state.listing);
    });
    res.json({ok:true});
  }));
  router.get('/connector/listing/commands/:id/file',integration,wrap(async(req,res)=>{
    if(!uuid(req.params.id))fail('任务标识无效');
    const j=(await pool.query("SELECT file_bytes FROM listing_flow_commands WHERE id=$1 AND status='processing' AND file_bytes IS NOT NULL",[req.params.id])).rows[0];
    if(!j)fail('图片不存在或任务已结束',404);
    res.type('application/octet-stream').send(j.file_bytes);
  }));
  router.post('/connector/listing/commands/:id/result',integration,wrap(async(req,res)=>{
    const {status,result,leaseToken}=req.body;
    if(!uuid(req.params.id)||!uuid(leaseToken)||!['succeeded','failed','unknown'].includes(status))fail('任务结果无效');
    await tx(async c=>{
      // A late real answer replaces "unknown" for the same lease.
      const j=(await c.query("UPDATE listing_flow_commands SET status=$3,result=$4,lease_until=NULL,file_bytes=CASE WHEN $3='succeeded' THEN NULL ELSE file_bytes END,updated_at=now() WHERE id=$1 AND lease_token=$2 AND status IN ('processing','unknown') RETURNING *",
        [req.params.id,leaseToken,status,JSON.stringify(result||{})])).rows[0];
      if(!j)fail('任务租约已失效',409);
      await c.query('UPDATE listing_flow_state SET poll_after=now() WHERE selection_id=$1',[j.selection_id]);
      if(j.kind==='folder_list')return;
      const r=(await c.query('SELECT * FROM product_opportunities WHERE id=$1',[j.selection_id])).rows[0];
      await recordListingWork(c,r,{action:j.kind,key:j.id,personId:j.actor_id,result:status==='succeeded'?'completed':status,summary:commandLabel(j.kind)+(status==='succeeded'?'':'：'+(result?.message||status)),detail:{message:result?.message||null}});
    });
    res.json({ok:true});
  }));
  router.post('/connector/listing/images/:id',integration,wrap(async(req,res)=>{
    const {leaseToken,base64,sha256,error}=req.body;
    if(!uuid(req.params.id)||!uuid(leaseToken))fail('图片回执无效');
    let bytes=null;
    if(!error){
      bytes=Buffer.from(String(base64||''),'base64');
      if(!bytes.length||bytes.length>2097152||createHash('sha256').update(bytes).digest('hex')!==sha256||bytes[0]!==255||bytes[1]!==216)fail('图片校验失败');
    }
    const r=await pool.query("UPDATE listing_flow_images SET status=$3,bytes=$4,expires_at=now()+CASE WHEN $3='ready' THEN interval '12 hours' ELSE interval '30 seconds' END WHERE id=$1 AND lease_token=$2 AND status='reading'",
      [req.params.id,leaseToken,bytes?'ready':'failed',bytes]);
    if(!r.rowCount)fail('图片任务已过期',409);
    res.json({ok:true});
  }));
}

/** Employee side, behind the workspace's existing sign-in and record access rules. */
export function mountListingFlow(router,{pool,tx,row,view,actor,person,admin,config,managed}){
  const connection=async()=>{
    const health=await config('listing-connection');
    return {online:!!health&&Date.now()-Date.parse(health.lastSeen)<90000,lastSeen:health?.lastSeen||null};
  };
  const manager=req=>admin(req.aioneIdentity)||managed(req);
  const present=(r,flow,command)=>{
    const stage=listingStage(r,{state:flow?.state});
    const open=command&&['queued','processing'].includes(command.status);
    return {...stage,...(open?{state:'sys',label:'正在执行：'+commandLabel(command.kind)}:{})};
  };
  router.get('/listing-flow/board',wrap(async(req,res)=>{
    const all=manager(req);
    const rows=(await pool.query(`SELECT p.*,${JOB},s.state AS flow_state,s.received_at,
        (SELECT jsonb_build_object('kind',kind,'status',status) FROM listing_flow_commands WHERE selection_id=p.id ORDER BY created_at DESC LIMIT 1) AS last_command,
        (SELECT id FROM selection_workspace_assets WHERE selection_id=p.id AND content_type LIKE 'image/%' ORDER BY position,created_at LIMIT 1) AS cover,
        (SELECT display_name FROM aione_employee_directory WHERE id=p.owner_person_id) AS owner_name
      FROM product_opportunities p LEFT JOIN listing_flow_state s ON s.selection_id=p.id
      WHERE p.selection_workspace IS NOT NULL AND ($1::boolean OR p.owner_person_id=$2) AND ($3='' OR p.selection_no ILIKE '%'||$3||'%' OR p.title ILIKE '%'||$3||'%' OR p.selection_workspace->'data'->>'item_name' ILIKE '%'||$3||'%' OR p.selection_workspace->'data'->>'item_code' ILIKE '%'||$3||'%')
        AND (p.archived_at IS NOT NULL)=$4 ORDER BY p.updated_at DESC LIMIT 300`,[all,person(req)||'',String(req.query.q||''),req.query.archived==='true'])).rows;
    res.json({steps:STEPS,connection:await connection(),items:rows.map(r=>({id:r.id,version:r.record_version,selectionNo:r.selection_no,title:r.selection_workspace.data?.item_name||r.title,itemCode:r.selection_workspace.data?.item_code||null,
      owner:r.owner_person_id,ownerName:r.owner_name,cover:r.cover,claimState:r.selection_workspace.pool?.state||null,stage:present(r,{state:r.flow_state},r.last_command)}))});
  }));
  const load=async(req,c=pool)=>{
    const r=await row(req,req.params.id,c);
    r.erp_job_status=(await c.query('SELECT status FROM selection_erp_jobs WHERE selection_id=$1 ORDER BY created_at DESC LIMIT 1',[r.id])).rows[0]?.status;
    const flow=(await c.query('SELECT state,received_at FROM listing_flow_state WHERE selection_id=$1',[r.id])).rows[0];
    return {r,flow};
  };
  router.get('/listing-flow/records/:id',wrap(async(req,res)=>{
    const {r,flow}=await load(req);
    // Someone is looking: ask the connector for current facts, at most every 10 seconds.
    await pool.query("UPDATE listing_flow_state SET poll_after=LEAST(poll_after,GREATEST(now(),COALESCE(received_at,'epoch')+interval '10 seconds')) WHERE selection_id=$1",[r.id]);
    const commands=(await pool.query('SELECT id,kind,status,result,actor_id,created_at,updated_at FROM listing_flow_commands WHERE selection_id=$1 ORDER BY created_at DESC LIMIT 30',[r.id])).rows;
    const work=(await pool.query('SELECT id,status,completed_at,result_summary FROM work_items WHERE id=$1',['product-listing:'+r.id])).rows[0]||null;
    const facts=(await pool.query('SELECT rows,version,updated_by AS "updatedBy",updated_at AS "updatedAt" FROM listing_flow_facts WHERE selection_id=$1',[r.id])).rows[0]||{rows:[],version:0};
    const pilot=await listingPilot(pool),held=itemCode(r)?listingBlock(pilot,r,itemCode(r)):null;
    // Opening needs a verified trial product; switching needs another product that ERP already has.
    const trial={limited:pilot.limited,current:pilot.selectionId===r.id,blocked:held,canOpen:manager(req)&&pilot.limited&&pilot.verified,
      canSwitch:manager(req)&&pilot.limited&&!!pilot.selectionId&&pilot.selectionId!==r.id&&!!itemCode(r)&&!listingBlock({limited:false},r,itemCode(r))};
    res.json({trial,facts,record:view(r),stage:present(r,flow,commands[0]),state:flow?.state||null,receivedAt:flow?.received_at||null,work,connection:await connection(),
      commands:commands.map(j=>({id:j.id,kind:j.kind,label:commandLabel(j.kind),status:j.status,message:j.result?.message||null,...(j.kind==='folder_list'?{files:j.result?.files||null,folder:j.result?.folder||null}:{}),actor:j.actor_id,at:j.created_at,updatedAt:j.updated_at}))});
  }));
  router.post('/listing-flow/records/:id/facts',wrap(async(req,res)=>{
    const rows=factRows(req.body.rows),version=Number(req.body.version)||0;
    res.json(await tx(async c=>{
      const r=await row(req,req.params.id,c,true);
      if(r.archived_at)fail('已归档商品不能修改资料',409);
      const old=(await c.query('SELECT version FROM listing_flow_facts WHERE selection_id=$1',[r.id])).rows[0];
      if((old?.version||0)!==version)fail('商品资料已被更新，请刷新后再修改',409);
      const saved=(await c.query(`INSERT INTO listing_flow_facts(selection_id,rows,updated_by) VALUES($1,$2,$3)
        ON CONFLICT(selection_id) DO UPDATE SET rows=$2,version=listing_flow_facts.version+1,updated_by=$3,updated_at=now() RETURNING rows,version`,[r.id,JSON.stringify(rows),actor(req)])).rows[0];
      await recordListingWork(c,r,{action:'facts',key:String(saved.version),personId:actor(req),summary:'补充商品资料',detail:{rows}});
      return saved;
    }));
  }));
  router.post('/listing-flow/records/:id/trial',wrap(async(req,res)=>{
    if(!manager(req))fail('只有管理员可以调整试运行范围',403);
    const open=req.body.open===true;
    await tx(async c=>{
      const r=await row(req,req.params.id,c,true),code=itemCode(r);
      if(!open&&(!code||r.archived_at))fail('请先完成商品建档',409);
      await changeListingPilot(c,{open,record:r,itemCode:code,actorId:actor(req)});
    });
    res.json({ok:true});
  }));
  router.post('/listing-flow/records/:id/commands',wrap(async(req,res)=>{
    requireSelectionErpWrites();requireSelectionErpRecord(req.params.id,actor(req));
    const {kind,requestKey,file}=req.body,payload=commandPayload(kind,req.body.payload);
    if(typeof requestKey!=='string'||!/^[\w-]{8,80}$/.test(requestKey))fail('缺少操作标识');
    let bytes=null;
    if(kind==='image_upload'){
      bytes=Buffer.from(String(file?.base64||''),'base64');
      const image=(bytes[0]===255&&bytes[1]===216)||bytes.subarray(0,4).equals(Buffer.from([137,80,78,71]))||bytes.toString('ascii',8,12)==='WEBP';
      if(!image||bytes.length>Math.min(uploadPolicy.maxBytes,20971520))fail('请上传有效的JPG、PNG或WebP图片');
    }
    const job=await tx(async c=>{
      const r=await row(req,req.params.id,c,true),code=itemCode(r);
      const prior=(await c.query('SELECT id,kind,status,selection_id FROM listing_flow_commands WHERE actor_id=$1 AND request_key=$2',[actor(req),requestKey])).rows[0];
      if(prior){if(prior.selection_id!==r.id||prior.kind!==kind)fail('操作标识已用于其他操作',409);return prior;}
      if(r.archived_at)fail('已归档商品不能继续上市操作',409);
      if(!code)fail('请先完成商品建档',409);
      if(kind!=='folder_list')await claimListingPilot(c,r,code,actor(req));
      // One action per kind at a time: repeated clicks cannot buy or publish twice.
      const open=(await c.query("SELECT id,kind,status,selection_id FROM listing_flow_commands WHERE selection_id=$1 AND kind=$2 AND status IN ('queued','processing') AND payload=$3::jsonb AND $2<>'image_upload'",[r.id,kind,JSON.stringify(payload)])).rows[0];
      if(open)return open;
      await c.query("INSERT INTO listing_flow_state(selection_id,item_code) VALUES($1,$2) ON CONFLICT(selection_id) DO NOTHING",[r.id,code]);
      return (await c.query(`INSERT INTO listing_flow_commands(id,selection_id,item_code,request_key,kind,payload,file_name,file_bytes,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,kind,status`,
        [randomUUID(),r.id,code,requestKey,kind,JSON.stringify(payload),file?.filename?String(file.filename).slice(0,200):null,bytes,actor(req)])).rows[0];
    });
    res.status(202).json({id:job.id,kind:job.kind,status:job.status});
  }));
  router.get('/listing-flow/records/:id/images/:asset',wrap(async(req,res)=>{
    const {r,flow}=await load(req),wanted=String(req.query.sha256||'');
    const known=(flow?.state?.cards||[]).some(k=>k.sources?.some(v=>v.asset===req.params.asset&&v.sha256===wanted)||(k.asset===req.params.asset&&k.sha256===wanted)||k.versions?.some(v=>v.asset===req.params.asset&&v.sha256===wanted));
    if(!known)fail('图片不存在或已有新版本',404);
    const code=itemCode(r);
    const j=(await pool.query(`INSERT INTO listing_flow_images(id,item_code,asset_id,sha256) VALUES($1,$2,$3,$4) ON CONFLICT(item_code,asset_id,sha256) DO UPDATE SET expires_at=GREATEST(listing_flow_images.expires_at,now()+interval '1 minute') RETURNING *`,[randomUUID(),code,req.params.asset,wanted])).rows[0];
    if(j.status==='failed')return res.status(503).json({error:'图片暂时无法读取，将自动重试'});
    if(j.status!=='ready')return res.status(202).json({pending:true});
    res.json({contentType:'image/jpeg',base64:j.bytes.toString('base64')});
  }));
}
