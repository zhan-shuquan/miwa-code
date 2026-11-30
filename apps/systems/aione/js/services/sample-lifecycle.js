// Shared factual projection. Purchase/receipt dates are persisted by the save transaction; refunds require explicit confirmation.
export const SAMPLE_GOALS=['核实商品质量','核实商品规格','验证实际功能','验证市场痛点','核实物流成本','获取实拍素材'];
export const SAMPLE_DISPOSITIONS=['待处理','保留样品','整改复测','退样退款','其他处理'];
export const SAMPLE_PHOTO_CATEGORIES=['产品整体','产品正面','产品侧面','产品背面','产品细节','原始包装','尺寸测量','重量测量','发货包装','内部结构','全部颜色及款式','配件及套装','功能演示','实际使用或穿戴','商品标签','商品缺陷','整改前后照片','其他补充','待分类'];
export const sampleTokyoDate=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function lifecycleDefaults(s={}){return {goals:[],goalNotes:'',verification:'待核实',differences:'',...s,disposition:{type:'待处理',location:'',use:'',plannedDate:'',retestItems:'',returnDate:'',tracking:'',returnShipping:null,refundDate:'',refundAmount:null,notes:'',...s.disposition},lifecycle:s.lifecycle||{events:[],completion:null}};}
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export function sampleTestBasis(s){return JSON.stringify(canonical({checks:s.checks,checkNotes:s.checkNotes,customChecks:s.customChecks,painResults:s.painResults,result:s.result,listing:s.listing,issues:s.issues,supplierFix:s.supplierFix,logisticsFix:s.logisticsFix,recheck:s.recheck,notes:s.notes,weight:s.weight,dimensions:s.dimensions,material:s.material,package:s.package,verification:s.verification,differences:s.differences}));}
export function sampleLifecycle(sample){const s=lifecycleDefaults(sample),d=s.disposition,events=s.lifecycle.events||[],last=type=>events.findLast(e=>e.type===type),completion=s.lifecycle.completion;
 const testComplete=!!completion&&completion.basis===sampleTestBasis(s),purchaseCost=s.unitPrice==null?null:s.quantity*Number(s.unitPrice)+Number(s.shipping||0);
 // A disposition cycle starts when its selection changes. Old receipts remain history.
 const cycle=last('disposition-selected')?.id||'initial',current=type=>events.findLast(e=>e.type===type&&e.cycle===cycle);
 const refund=current('refund-received'),sent=current('return-shipped'),done=current('disposition-completed');
 const refundReceived=Number(last('refund-received')?.amount||0),refundMatches=!!refund&&Number(refund.amount)===Number(d.refundAmount)&&refund.date===d.refundDate,returnMatches=!!sent&&Number(sent.shipping)===Number(d.returnShipping||0)&&sent.date===d.returnDate;
 const dispositionComplete=!!done&&done.disposition===d.type&&(d.type!=='退样退款'||(refundMatches&&returnMatches&&events.indexOf(done)>Math.max(events.indexOf(refund),events.indexOf(sent))))&&(d.type!=='整改复测'||(current('retest-confirmed')?.completionId===completion?.eventId&&done.completionId===completion?.eventId));
 const dispositionStatus=d.type==='退样退款'?(dispositionComplete?'处理完成':refundMatches&&returnMatches?'退款已确认':refund&&!refundMatches?'退款资料待确认':sent&&!returnMatches?'退样资料待确认':sent?'已寄出，待退款':'待退样'):dispositionComplete?'处理完成':d.type==='整改复测'?'待复测':d.type==='保留样品'?'待确认保留':d.type==='其他处理'?'待确认处理':'待处理';
 const stage=!s.required?'无需测样':testComplete&&dispositionComplete?'业务完成':!s.purchaseDate?'待采购':!s.arrivalDate?'待到样':!testComplete?'测试中':dispositionStatus;
 return {stage,next:!s.required?'无需样品操作':testComplete&&dispositionComplete?'查看报告':!s.purchaseDate?'填写采购日期并保存':!s.arrivalDate?'确认样品到货':!testComplete?'完成测试并确认':dispositionStatus,purchaseCost,refundReceived,netCost:purchaseCost==null?null:purchaseCost+Number(last('return-shipped')?.shipping||0)-refundReceived,testComplete,dispositionComplete,closed:testComplete&&dispositionComplete,dispositionStatus,cycle,events};
}
