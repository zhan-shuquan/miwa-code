import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {marketReportHtml} from './market-report-template.js';
import {htmlPdf} from './report-pdf.js';
import {assetKind} from './selection-asset-kind.js';
import {requestReportFiles} from './selection-report-files.js';
const hash=v=>createHash('sha256').update(v).digest('hex');
const archiveState=jobs=>!jobs.length?'awaiting_formal_number':jobs.every(j=>j.status==='succeeded')?'local_completed':'queued';
const fail=(message,status=400)=>{const e=Error(message);e.statusCode=status;throw e;};
export function mountMarketReport(router,deps){return mountSelectionReport(router,deps);}
export function mountSelectionReport(router,{run,tx,row,view,pool,config,calculate,event,actor,allowReportSync=true},{kind='market',label='市场调研报告',render=marketReportHtml,prepare=async()=>({})}={}){
 const reportKey=kind+'Reports';
 const syncReportFiles=(...args)=>allowReportSync?requestReportFiles(...args):Promise.resolve([]);
 router.post('/records/:id/'+kind+'-report',run(async(req,res)=>{
  if(!['html','pdf'].includes(req.body.format))fail('报告格式无效');
  const r=await row(req,req.params.id);if(r.archived_at)fail('归档记录只读',409);if(Number(req.body.version)!==r.record_version)fail('资料已更新，请重新打开后生成报告',409);
  const record=view(r),snapshot=await config('erp'),pricing=await calculate(record.data,snapshot);
  const prepared=await prepare(record,snapshot,calculate);
  const rows=(await pool.query('SELECT id,filename,content_type,sha256,bytes FROM selection_workspace_assets WHERE selection_id=$1 ORDER BY position,created_at',[r.id])).rows.filter(a=>(kind==='market'?['product','market']:['product','market','sample']).includes(assetKind(r,a.id)));
  if(rows.reduce((n,a)=>n+a.bytes.length,0)>100*1024*1024)fail('报告参考资料过大，请精简后重试');
  const fingerprint=hash(JSON.stringify({template:kind==='market'?4:3,data:record.data,...(kind==='market'?{market:record.assessments?.market}:{sample:record.assessments?.sample,marketPainPoints:record.assessments?.market?.painPoints,prepared}),pricing:{results:Object.fromEntries(Object.entries(pricing.results||{}).filter(([k])=>k!=='custom_aione_calculated_at')),status:pricing.status,ruleVersion:pricing.ruleVersion,parameterVersion:pricing.parameterVersion},images:rows.map(a=>[a.id,a.sha256]),actor:record.assessments?.updatedBy}));
  const existing=(record[reportKey]||[]).find(v=>v.fingerprint===fingerprint);
  if(req.body.format==='pdf'&&existing){const jobs=await tx(async c=>syncReportFiles(c,await row(req,r.id,c,true),actor(req)));return res.json({...existing,archive:archiveState(jobs)});}
  const assets=[];for(const a of rows){const uri=a.content_type.startsWith('image/')?'data:image/jpeg;base64,'+(await sharp(a.bytes,{limitInputPixels:40000000}).rotate().resize(1000,800,{fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer()).toString('base64'):'';assets.push({...a,bytes:undefined,role:assetKind(r,a.id),uri});}
  const brand='data:image/svg+xml;base64,'+(await readFile(new URL('../../../assets/brand/miwa-company-mark.svg',import.meta.url))).toString('base64');
  const generatedAt=new Date().toISOString();record.channelNames=Object.fromEntries((snapshot.selectionChannels||[]).map(c=>[c.channel_code,c.channel_name]));
  const actorName=kind==='sample'?(await pool.query('SELECT display_name FROM aione_employee_directory WHERE id=$1',[actor(req)])).rows[0]?.display_name||record.assessments?.sample?.lifecycle?.events?.findLast(e=>e.actor===actor(req))?.actorName||'已记录操作人':actor(req);
  const html=render({record,pricing,assets,brand,generatedAt,actorName,...prepared});
  if(req.body.format==='html')return res.json({html,generatedAt,fingerprint});
  const bytes=await htmlPdf(html);if(bytes.length>25*1024*1024)fail('报告超过附件大小限制');
  const result=await tx(async c=>{const current=await row(req,r.id,c,true);if(current.record_version!==r.record_version)fail('生成期间资料已变化，请重新生成',409);const reports=current.selection_workspace[reportKey]||[],prior=reports.find(v=>v.fingerprint===fingerprint);if(prior)return {...prior,archive:current.selection_workspace.formalNumber?.code?'queued':'awaiting_formal_number'};
   const baseName=(record.data.item_code||record.selectionNo).replace(/[^a-zA-Z0-9_-]/g,'_')+'_'+label;
   const filename=baseName+'_'+generatedAt.replace(/[^0-9]/g,'').slice(0,14)+'_'+fingerprint.slice(0,8)+'.pdf';
   const assetId=randomUUID();await c.query('INSERT INTO selection_workspace_assets(id,selection_id,filename,content_type,bytes,sha256,position) VALUES($1,$2,$3,$4,$5,$6,0)',[assetId,r.id,filename,'application/pdf',bytes,hash(bytes)]);
   const report={assetId,filename,...(kind==='sample'?{kind,downloadName:baseName+'.pdf',parameterVersion:pricing.parameterVersion,ruleVersion:pricing.ruleVersion}:{}),generatedAt,generatedBy:actor(req),fingerprint,sourceVersion:r.record_version};const ws={...current.selection_workspace,reportAssetIds:[...(current.selection_workspace.reportAssetIds||[]),assetId],[reportKey]:[...reports,report]};
   const updated=(await c.query('UPDATE product_opportunities SET selection_workspace=$2 WHERE id=$1 RETURNING *',[r.id,JSON.stringify(ws)])).rows[0];await event(c,req,updated,'export-'+kind+'-report',{assetId,fingerprint});const jobs=await syncReportFiles(c,updated,actor(req));return {...report,archive:archiveState(jobs)};
  });res.json(result);
 }));
}
