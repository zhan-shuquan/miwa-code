import {randomUUID} from 'node:crypto';
import {sampleLifecycle,sampleTestBasis,sampleTokyoDate} from '../../../js/services/sample-lifecycle.js';
const fail=message=>{const e=Error(message);e.statusCode=400;throw e;};
const ACTIONS=['purchase-confirmed','receipt-confirmed','inspection-confirmed','test-confirmed','return-requested','return-shipped','refund-received','retest-confirmed','disposition-completed'];
export function applySampleAction(next,old,intent,identity,now=new Date()){
 const s=next,events=structuredClone(old.lifecycle?.events||[]);
 s.lifecycle={events,completion:old.lifecycle?.completion||null};
 if(s.lifecycle.completion?.basis!==sampleTestBasis(s))s.lifecycle.completion=null;
 const append=(type,detail={})=>{const event={id:randomUUID(),type,at:now.toISOString(),businessDate:sampleTokyoDate(now),actor:identity.id,actorName:identity.name||'',...detail};events.push(event);return event;};
 if(s.disposition.type!==old.disposition?.type)append('disposition-selected',{disposition:s.disposition.type});
 // Dates become facts only inside the successful save transaction. Corrections retain history.
 if(s.required){
  for(const [key,type] of [['purchaseDate','purchase-confirmed'],['arrivalDate','receipt-confirmed']]){
   if(s[key]!==old[key]){const prior=events.findLast(e=>e.type===type);if(s[key]||prior)append(type,{date:s[key]||'',automatic:true,...(prior?{correctionOf:prior.id}:{})});}
  }
  s.purchase=s.arrivalDate?'已到货':s.purchaseDate?'已采购':'未采购';
  const measured=v=>JSON.stringify([v.dimensions,v.weight,v.material,v.color,v.style,v.otherParameters,v.package?.length,v.package?.width,v.package?.height,v.package?.weight]);
  const values=[s.dimensions,s.weight,s.material,s.color,s.style,s.otherParameters,s.package?.length,s.package?.width,s.package?.height,s.package?.weight];
  if(measured(s)!==measured(old)&&values.some(v=>v!=null&&v!=='')){s.acceptanceDate||=old.acceptanceDate||sampleTokyoDate(now);append('inspection-confirmed',{date:s.acceptanceDate,automatic:true,revision:true});}
 }
 if(!intent)return null;
 if(!ACTIONS.includes(intent.type)||!/^[-\w]{8,100}$/.test(intent.id||''))fail('样品确认动作无效');
 if(events.some(e=>e.requestId===intent.id))return null;
 if(!s.required)fail('无需测样状态不能确认样品动作');
 const state=sampleLifecycle(s),d=s.disposition,detail={requestId:intent.id,cycle:state.cycle};
 const has=type=>events.some(e=>e.type===type);
 const current=type=>events.some(e=>e.type===type&&e.cycle===state.cycle);
 if(['return-shipped','refund-received'].includes(intent.type)&&has(intent.type)&&!current(intent.type))fail('已有退样或退款事实；多次退样退款请人工核实，不自动结算');
 const today=sampleTokyoDate(now);
 switch(intent.type){
 case 'purchase-confirmed':if(has(intent.type))return null;s.purchaseDate||=today;s.purchase='已采购';detail.date=s.purchaseDate;break;
 case 'receipt-confirmed':if(has(intent.type))return null;s.arrivalDate||=today;s.purchase='已到货';detail.date=s.arrivalDate;break;
 case 'inspection-confirmed':s.acceptanceDate||=today;detail.date=s.acceptanceDate;break;
 case 'test-confirmed':{
  if(state.testComplete)return null;
  const pending=[...Object.values(s.checks),...s.customChecks.map(c=>c.status)].includes('待测试');
  if(pending&&intent.allowPending!==true)fail('仍有待测试项目，请明确确认保留未完成项目');
  if(s.result==='待测试')fail('请填写测试结论后确认完成');
  detail.basis=sampleTestBasis(s);s.testDate=today;break;
 }
 case 'return-requested':if(d.type!=='退样退款')fail('当前不是退样退款处理');if(current(intent.type))return null;break;
 case 'return-shipped':if(d.type!=='退样退款')fail('当前不是退样退款处理');d.returnDate||=today;{const prior=events.findLast(e=>e.type===intent.type&&e.cycle===state.cycle);if(prior&&prior.date===d.returnDate&&Number(prior.shipping)===Number(d.returnShipping||0))return null;if(prior)detail.correctionOf=prior.id;}detail.date=d.returnDate;detail.shipping=Number(d.returnShipping||0);break;
 case 'refund-received':if(d.type!=='退样退款'||!current('return-shipped'))fail('请先确认退样已寄出');if(d.refundAmount==null)fail('请填写实际到账金额');d.refundDate||=today;{const prior=events.findLast(e=>e.type===intent.type&&e.cycle===state.cycle);if(prior&&prior.date===d.refundDate&&Number(prior.amount)===Number(d.refundAmount))return null;if(prior)detail.correctionOf=prior.id;}detail.date=d.refundDate;detail.amount=d.refundAmount;break;
 case 'retest-confirmed':if(d.type!=='整改复测'||!state.testComplete)fail('请完成复测并重新确认测试结论');if(events.findLast(e=>e.type===intent.type&&e.cycle===state.cycle)?.completionId===s.lifecycle.completion.eventId)return null;detail.completionId=s.lifecycle.completion.eventId;break;
 case 'disposition-completed':if(d.type==='待处理')fail('请选择实际处理方式');if(d.type==='退样退款'){const refund=events.findLast(e=>e.type==='refund-received'&&e.cycle===state.cycle),sent=events.findLast(e=>e.type==='return-shipped'&&e.cycle===state.cycle);if(!refund||refund.amount!==d.refundAmount||refund.date!==d.refundDate||!sent||sent.shipping!==Number(d.returnShipping||0)||sent.date!==d.returnDate)fail('退样或退款资料尚未确认');}if(d.type==='整改复测'&&events.findLast(e=>e.type==='retest-confirmed'&&e.cycle===state.cycle)?.completionId!==s.lifecycle.completion?.eventId)fail('复测尚未确认');if(state.dispositionComplete)return null;detail.disposition=d.type;detail.completionId=s.lifecycle.completion?.eventId||null;break;
 }
 const event=append(intent.type,detail);
 if(intent.type==='test-confirmed')s.lifecycle.completion={eventId:event.id,basis:detail.basis,at:event.at,actor:event.actor,actorName:event.actorName};
 return event;
}
