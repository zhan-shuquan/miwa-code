// Read-only presentation groups over existing selectionStage facts, never persisted states.
// ERP processing and task acceptance remain separate facts; mutually exclusive outcomes share one decision node.
export const selectionBusinessPhases=Object.freeze([
 {key:'responsibility',label:'认领／分配',relation:'sequence'},
 {key:'preparation',label:'资料录入与评估',relation:'sequence'},
 {key:'decision',label:'确认或淘汰',relation:'conditional'},
]);
export function selectionPhaseFor(record) {
 const stage=record.stage?.code;
 if(stage==='unclaimed')return 'responsibility';
 if(['need_source','source_found','entering'].includes(stage))return 'preparation';
 if(['await_confirmation','confirmed','erp_processing','erp_success','no_source'].includes(stage))return 'decision';
 return ''; // Archived records remain available through the original status filter, not an artificial work step.
}
