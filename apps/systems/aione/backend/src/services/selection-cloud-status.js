import {createHash} from 'node:crypto';
import {fail} from './selection-workspace-contract.js';

export function cloudGeneration(job) {
  return createHash('sha256').update(JSON.stringify([job.id,job.result?.files,job.result?.folder])).digest('hex');
}
// File generation identity is independent of unrelated operating-price edits.
export function cloudTarget(job) {
  const files=job.result?.files;
  return job.status==='succeeded' && job.result?.state==='saved' && job.result?.erpVerified===true
    && Array.isArray(files) && files.some(f=>f.name==='aione-manifest.json' && /^[a-f0-9]{64}$/i.test(f.sha256));
}
export function validateCloudReceipt(body,job) {
  if(!cloudTarget(job) || body.generation!==cloudGeneration(job))fail('资料版本已变化，请重新核验',409);
  if(!/^[a-f0-9-]{36}$/i.test(body.receiptId||''))fail('云端回执编号无效',400);
  if(body.wps?.state!=='manual_required')fail('WPS缺少可靠自动核验依据',400);
  if(!['verified','pending','local_changed','unavailable'].includes(body.googleDrive?.state))fail('云端状态无效',400);
  if(body.googleDrive.state==='verified' && (body.googleDrive.method!=='rclone-md5-manifest' || !Number.isInteger(body.googleDrive.fileCount) || body.googleDrive.fileCount<2 || !/^[a-f0-9]{64}$/.test(body.googleDrive.manifestSha256||'')))fail('缺少逐文件核验依据',400);
  if(body.googleDrive.state==='verified' && body.googleDrive.manifestSha256!==job.result.files.find(f=>f.name==='aione-manifest.json').sha256.toLowerCase())fail('清单版本不匹配',409);
  const checked=Date.parse(body.checkedAt);
  if(!Number.isFinite(checked)||checked>Date.now()+60000||checked<Date.now()-86400000)fail('核验时间无效或已过期',409);
  return {generation:body.generation,receiptId:body.receiptId,checkedAt:new Date(checked).toISOString(),
    wps:{state:'manual_required',reason:'no_reliable_cloud_receipt'},
    googleDrive:{state:body.googleDrive.state,...(body.googleDrive.state==='verified'?{method:body.googleDrive.method,fileCount:body.googleDrive.fileCount,manifestSha256:body.googleDrive.manifestSha256}:{} )}};
}

export function mountCloudStatus(router,{pool,tx,run}) {
  router.get('/cloud-status/pending',run(async(_req,res)=>{
    const rows=(await pool.query(`SELECT j.* FROM selection_erp_commands j JOIN product_opportunities p ON p.id=j.selection_id
      WHERE j.kind='product_files' AND j.status='succeeded' AND j.result->>'erpVerified'='true'
      AND p.selection_workspace->'fileSync'->>'status'='succeeded'
      AND p.selection_workspace->'fileSync'->'files'=j.result->'files'
      AND NOT EXISTS(SELECT 1 FROM selection_erp_commands n WHERE n.selection_id=j.selection_id AND n.kind='product_files' AND (n.created_at>j.created_at OR (n.created_at=j.created_at AND n.id>j.id)))
      AND COALESCE((p.selection_workspace->'fileSync'->'cloudStatus'->>'receivedAt')::timestamptz,'epoch'::timestamptz) < now()-interval '10 minutes'
      ORDER BY COALESCE(p.selection_workspace->'fileSync'->'cloudStatus'->>'receivedAt',''),j.created_at LIMIT 5`)).rows;
    res.json({jobs:rows.filter(cloudTarget).map(j=>({id:j.id,selectionId:j.selection_id,code:j.result.code,folder:j.result.folder,files:j.result.files,generation:cloudGeneration(j)}))});
  }));
  router.post('/cloud-status/:id',run(async(req,res)=>{
    await tx(async c=>{
      const job=(await c.query("SELECT * FROM selection_erp_commands WHERE id=$1 AND kind='product_files' FOR UPDATE",[req.params.id])).rows[0];
      if(!job)fail('资料任务不存在',404);
      const record=(await c.query('SELECT * FROM product_opportunities WHERE id=$1 FOR UPDATE',[job.selection_id])).rows[0];
      const latest=(await c.query("SELECT id FROM selection_erp_commands WHERE selection_id=$1 AND kind='product_files' ORDER BY created_at DESC,id DESC LIMIT 1",[job.selection_id])).rows[0];
      const current=record?.selection_workspace?.fileSync;
      if(latest?.id!==job.id || current?.status!=='succeeded' || JSON.stringify(current.files)!==JSON.stringify(job.result.files))fail('资料任务已被更新',409);
      const receipt=validateCloudReceipt(req.body,job);
      if(current.cloudStatus?.receiptId===receipt.receiptId)return;
      if(current.cloudStatus?.checkedAt && current.cloudStatus.checkedAt>=receipt.checkedAt)fail('较旧的核验结果',409);
      receipt.receivedAt=new Date().toISOString();
      await c.query("UPDATE product_opportunities SET selection_workspace=jsonb_set(selection_workspace,'{fileSync,cloudStatus}',$2::jsonb) WHERE id=$1",[job.selection_id,JSON.stringify(receipt)]);
      if(current.cloudStatus?.generation!==receipt.generation || current.cloudStatus?.googleDrive?.state!==receipt.googleDrive.state)
        await c.query("INSERT INTO selection_workspace_events(selection_id,actor_id,action,version,detail) VALUES($1,'system:erp-connector','cloud-files-verification',$2,$3)",[job.selection_id,record.record_version,JSON.stringify(receipt)]);
    });res.json({ok:true});
  }));
}
