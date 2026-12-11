import {selectionErpRecordAllowed} from './selection-erp-write-policy.js';
import {randomUUID} from 'node:crypto';
export async function requestReportFiles(c,record,actor){
 if(!selectionErpRecordAllowed(record.id,actor))return [];
 const ws=record.selection_workspace;if(!['confirmed','submitted'].includes(ws.status)||!ws.formalNumber?.code)return [];
 const jobs=[];for(const report of [...(ws.marketReports||[]),...(ws.sampleReports||[])]){const asset=(await c.query('SELECT id,filename,content_type,sha256 FROM selection_workspace_assets WHERE id=$1 AND selection_id=$2',[report.assetId,record.id])).rows[0];if(!asset)continue;
 const kind=report.kind==='sample'?'sample':'market';
 const filename=ws.formalNumber.code+'_'+(kind==='sample'?'样品测试报告':'市场调研报告')+'_'+report.generatedAt.replace(/[^0-9]/g,'').slice(0,14)+'_'+report.fingerprint.slice(0,8)+'.pdf';
 const payload={selectionId:record.id,selectionNo:record.selection_no,owner:record.owner_person_id,status:ws.status,data:{...ws.data,item_code:ws.formalNumber.code},actor,version:record.record_version,assets:[{...asset,filename,role:'report'}],reportOnly:true,allowPublish:false,allowPaidAI:false,allowEmail:false};
 payload.reportKind=kind;
 jobs.push((await c.query("INSERT INTO selection_erp_commands(id,command_key,kind,selection_id,payload) VALUES($1,$2,'product_files',$3,$4) ON CONFLICT(command_key) DO UPDATE SET status=CASE WHEN selection_erp_commands.status='failed' THEN 'queued' ELSE selection_erp_commands.status END RETURNING id,status",[randomUUID(),kind+'-report:'+record.id+':'+asset.sha256,record.id,JSON.stringify(payload)])).rows[0]);}return jobs;
}
