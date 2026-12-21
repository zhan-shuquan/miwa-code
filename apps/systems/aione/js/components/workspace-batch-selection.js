// Optional platform-wide selection mode; business eligibility and commands are supplied by callers.
export function batchActionEligible(records,predicate,requireAllEligible=false){return records.length>0&&(requireAllEligible?records.every(predicate):records.some(predicate));}
export function createWorkspaceBatchSelection(toolbar,{alwaysVisible=false,requireAllEligible=false,canSelect=()=>true,canConfirm=canSelect,label='确认',onConfirm,secondaryActions=[],onChange=()=>{}}={}){
  let active=false,busy=false,items=[];
  const selected=new Set(),host=document.createElement('div');
  host.className='miwa-workspace-batch';host.dataset.workspaceBatch='';
  const trigger=document.createElement('button');trigger.type='button';trigger.textContent='批量操作';trigger.dataset.batchEnter='';
  const controls=document.createElement('div');controls.dataset.batchControls='';controls.hidden=true;
  const allLabel=document.createElement('label'),all=document.createElement('input');all.type='checkbox';all.dataset.batchAll='';all.setAttribute('aria-label','全选当前筛选结果');allLabel.append(all,'全选');
  const count=document.createElement('span');count.dataset.batchCount='';count.setAttribute('aria-live','polite');
  const confirm=document.createElement('button');confirm.type='button';confirm.textContent=label;confirm.className='miwa-object-primary';confirm.dataset.batchConfirm='';
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent=toolbar.closest('.miwa-workspace-adaptive')?'退出批量':'取消';cancel.dataset.batchCancel='';
  const message=document.createElement('span');message.setAttribute('role','status');
  const extra=secondaryActions.map(action=>{const b=document.createElement('button');b.textContent=action.label;b.dataset.batchAction=action.key;b.onclick=async()=>{if(busy)return;const records=eligible().filter(r=>selected.has(String(r.id))&&(action.canConfirm||canSelect)(r));if(!records.length||(requireAllEligible&&records.length!==selected.size))return;busy=true;sync();try{if(await action.onConfirm(records)!==false){active=false;selected.clear();}}catch(e){message.textContent=e.message;}finally{busy=false;change();}};return b;});
  controls.append(allLabel,count,confirm,...extra,cancel,message);host.append(trigger,controls);toolbar.append(host);
  const eligible=()=>items.filter(canSelect);
  function sync(){
    const available=eligible();for(const id of selected)if(!available.some(r=>String(r.id)===id))selected.delete(id);
    trigger.hidden=active;trigger.disabled=!available.length;trigger.setAttribute('aria-expanded',String(active));controls.hidden=!active;
    toolbar.classList.toggle('is-selecting',active);count.textContent='已选 '+selected.size+' 条';
    all.checked=available.length>0&&available.every(r=>selected.has(String(r.id)));all.indeterminate=selected.size>0&&!all.checked;
    all.disabled=busy||!available.length;cancel.disabled=busy;const chosen=available.filter(r=>selected.has(String(r.id)));confirm.disabled=busy||!batchActionEligible(chosen,canConfirm,requireAllEligible);extra.forEach((b,i)=>{const eligible=secondaryActions[i].canConfirm||canSelect;b.disabled=busy||!batchActionEligible(chosen,eligible,requireAllEligible);b.hidden=requireAllEligible&&chosen.length>0&&!chosen.some(eligible);});
  }
  function change(){sync();onChange();}
  function close(){if(busy)return;active=false;selected.clear();message.textContent='';change();trigger.focus();}
  trigger.onclick=()=>{active=true;message.textContent='';change();all.focus();};
  cancel.onclick=close;
  all.onchange=()=>{for(const item of eligible())all.checked?selected.add(String(item.id)):selected.delete(String(item.id));change();};
  confirm.onclick=async()=>{
    if(busy||!selected.size||confirm.disabled)return;busy=true;sync();message.textContent='正在保存…';
    try{const ok=await onConfirm(eligible().filter(r=>selected.has(String(r.id))&&canConfirm(r)));if(ok!==false){active=false;selected.clear();message.textContent='';}else message.textContent='部分记录未完成，请查看提示。';}
    catch(e){message.textContent=e.message;}
    finally{busy=false;change();}
  };
  host.addEventListener('keydown',e=>{if(e.key==='Escape'&&active&&!busy){e.preventDefault();close();}});
  sync();
  return Object.freeze({
    cancel:close,
    reset(){selected.clear();sync();},
    setItems(next){items=next;sync();},
    mount(item,container){
      if((!active&&!alwaysVisible)||!canSelect(item)||!container)return;
      const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.dataset.batchItem=String(item.id);checkbox.checked=selected.has(String(item.id));checkbox.disabled=busy;
      checkbox.setAttribute('aria-label','选择 '+(item.title||item.id));
      const object=container.closest('[data-object-id]');object?.classList.toggle('is-selected',checkbox.checked);
      checkbox.onchange=()=>{if(busy){checkbox.checked=selected.has(String(item.id));return;}active=true;checkbox.checked?selected.add(String(item.id)):selected.delete(String(item.id));object?.classList.toggle('is-selected',checkbox.checked);sync();};container.prepend(checkbox);
    },
  });
}
