import {escapeHtml as esc} from '../services/market-research.js';

// Shared by market research and sample testing; state is presentation-only.
export function createAssessmentModules({panel,modules,key,on,attribute}){
 let stored={};try{const value=JSON.parse(localStorage.getItem(key)||'{}');if(value&&typeof value==='object')stored=value;}catch{}
 const details=modules.map(({section,id,icon='◎'})=>{
  const el=document.createElement('details');el.className='sample-module';el.dataset[attribute]=String(id);el.open=stored[id]!==false;
  const title=section.querySelector('h3');
  const header=document.createElement('summary'),symbol=document.createElement('span'),label=document.createElement('strong'),status=document.createElement('small');
  symbol.className='sample-module-icon';symbol.setAttribute('aria-hidden','true');symbol.textContent=icon;label.textContent=title.textContent;status.dataset.moduleSummary='';header.append(symbol,label,status);
  title.remove();el.append(header,section);panel.append(el);
  on(el,'toggle',()=>{stored[id]=el.open;try{localStorage.setItem(key,JSON.stringify(stored));}catch{}});
  return el;
 });
 const toolbar=document.createElement('div');toolbar.className='sample-actions';toolbar.innerHTML='<button type="button" data-expand>全部展开</button><button type="button" data-collapse>全部折叠</button>';panel.prepend(toolbar);
 const setOpen=open=>details.filter(el=>!el.hidden).forEach(el=>{el.open=open;});
 on(toolbar.querySelector('[data-expand]'),'click',()=>setOpen(true));on(toolbar.querySelector('[data-collapse]'),'click',()=>setOpen(false));
 return {details,toolbar};
}
export function assessmentGoalOptions({name,required,skip,needed}){
 return '<div class="sw-assessment-platforms"><label><input type="radio" name="'+esc(name)+'" value="false" '+(!required?'checked':'')+'>'+esc(skip)+'</label><label><input type="radio" name="'+esc(name)+'" value="true" '+(required?'checked':'')+'>'+esc(needed)+'</label></div>';
}
