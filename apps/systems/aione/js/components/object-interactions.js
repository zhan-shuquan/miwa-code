import {renderSemanticIcons} from '../config/semantic-icons.js';
// Shared object conversation surface. API adapter enforces object access on every operation.
export async function openObjectInteractions({api,object,personId,href,onChanged=()=>{},mode='comment',anchor}) {
 const dialog=document.createElement('dialog');dialog.className='miwa-member-popover miwa-interaction-popover';dialog.dataset.interactionMode=mode;
 const labels={comment:'评论与回复',share:'分享／转发',mention:'@成员'};
 dialog.innerHTML='<header><strong></strong><button type="button" aria-label="关闭">×</button></header><div data-dialog-body></div>';
 dialog.querySelector('strong').textContent=(labels[mode]||labels.comment)+' · '+object.selectionNo;
 document.body.append(dialog);dialog.showModal();
 const rect=anchor?.getBoundingClientRect();
 const focusBar=anchor?.closest('.miwa-object-interaction-bar'),focusKind=anchor?.dataset.interaction;
 dialog.style.left=Math.max(8,Math.min(rect?.left||8,window.innerWidth-328))+'px';
 dialog.style.top=Math.max(8,Math.min(rect?.bottom||80,window.innerHeight-440))+'px';
 const position=()=>{const height=dialog.getBoundingClientRect().height;if(!rect)return;const below=window.innerHeight-rect.bottom-8,above=rect.top-8;dialog.style.maxHeight=Math.max(120,Math.max(below,above)-6)+'px';dialog.style.top=(below>=height?rect.bottom+6:Math.max(8,rect.top-Math.min(height,above-6)-6))+'px';};
 const close=()=>{if(!busy)dialog.close();};
 dialog.querySelector('header button').onclick=close;
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();const target=anchor?.isConnected?anchor:[...(focusBar?.querySelectorAll('[data-interaction]')||[])].find(b=>b.dataset.interaction===focusKind);target?.focus();},{once:true});
 dialog.addEventListener('click',e=>{const b=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))close();});
 const host=dialog.querySelector('[data-dialog-body]'),status=document.createElement('p'),thread=document.createElement('div'),form=document.createElement('form');
 status.setAttribute('role','status');thread.className='miwa-object-conversation';
 form.innerHTML='<label><span data-input-label></span><textarea name="body" maxlength="4000" rows="2"></textarea></label><div data-recipient-area><input type="search" placeholder="搜索姓名或员工编号" aria-label="搜索接收成员"><div data-recipients></div></div><p data-reply></p><button type="submit"></button>';
 form.querySelector('[data-input-label]').textContent=mode==='comment'?'评论':'说明（可选）';form.querySelector('[type=submit]').textContent=mode==='comment'?'发表评论':mode==='mention'?'发送提醒':'分享给成员';
 form.querySelector('[data-recipient-area]').hidden=mode==='comment';
 if(mode==='comment')host.append(thread);host.append(form,status);
 let state,reply=null,busy=false,requestId=crypto.randomUUID();const selected=new Set();
 const name=id=>state.people.find(p=>p.id===id)?.displayName||state.people.find(p=>p.id===id)?.display_name||id;
 function members(){const list=form.querySelector('[data-recipients]'),q=form.querySelector('[type=search]').value.trim().toLowerCase();list.replaceChildren();
  for(const p of state.people.filter(p=>[name(p.id),p.id].join(' ').toLowerCase().includes(q))){const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=selected.has(p.id);box.onchange=()=>box.checked?selected.add(p.id):selected.delete(p.id);label.append(box,name(p.id)+' · '+p.id);list.append(label);}}
 async function load(){state=await api('');onChanged(state.reactions);members();thread.replaceChildren();
  if(mode!=='comment'){position();return;}
  for(const m of state.messages){const article=document.createElement('article'),heading=document.createElement('strong'),body=document.createElement('p');heading.textContent=name(m.person_id)+' · '+new Date(m.created_at).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo'});body.textContent=m.body;article.append(heading,body);
   if(m.parent_id){const quote=document.createElement('small');quote.textContent='回复：'+(state.messages.find(p=>p.id===m.parent_id)?.body||'较早评论');article.append(quote);}
   if(m.kind==='comment'){const b=document.createElement('button');b.textContent='回复';b.onclick=()=>{reply=m.id;selected.add(m.person_id);form.querySelector('[data-reply]').textContent='回复 '+name(m.person_id);form.elements.body.focus();};article.append(b);}thread.append(article);}position();}
 form.querySelector('[type=search]').oninput=()=>{if(state)members();};
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;if(mode!=='comment'&&!selected.size){status.textContent='请选择有访问权限的成员';return;}busy=true;form.querySelector('[type=submit]').disabled=true;
  try{await api('/messages','POST',{kind:mode==='share'?'share':'comment',body:form.elements.body.value.trim()||(mode==='mention'?'请查看此商品。':''),parentId:mode==='comment'?reply:null,recipients:[...selected],requestId});requestId=crypto.randomUUID();form.elements.body.value='';reply=null;form.querySelector('[data-reply]').textContent='';status.textContent='已发送；不会创建任务或改变责任人。';await load();window.dispatchEvent(new CustomEvent('aione:work-items-changed'));}
  catch(error){status.textContent=error.message;}finally{busy=false;form.querySelector('[type=submit]').disabled=false;}};
 if(mode==='share'){const copy=document.createElement('button');copy.type='button';copy.textContent='复制对象链接';copy.onclick=async()=>{try{await navigator.clipboard.writeText(new URL(href,location.href).href);status.textContent='已复制，访问仍需原有权限。';}catch{status.textContent='复制失败，请重试。';}};host.append(copy);}
 try{status.textContent='正在加载…';await load();status.textContent='';(mode==='comment'?form.elements.body:form.querySelector('[type=search]')).focus();}catch(error){status.textContent=error.message;form.querySelector('[type=submit]').disabled=true;}
 return dialog;
}

// Card and list share direct actions; no extra per-row read requests.
export function mountObjectInteractions(host,{modal,api,object,personId,href,unifiedMenu=false,directCommunication=false,compactList=false}) {
 const bar=document.createElement('div');bar.className='miwa-object-interaction-bar';bar.setAttribute('aria-label','商品互动');host.append(bar);
 if(unifiedMenu)host.classList.add('miwa-object-unified-actions');
 const menu=unifiedMenu?host.querySelector('.miwa-object-actions-menu--grouped'):null;
 const menuBody=menu?.querySelector('.miwa-object-grouped-menu');
 let menuGroup;
 if(menuBody){menuGroup=document.createElement('section');menuGroup.dataset.actionGroup='interaction';menuGroup.setAttribute('aria-label','沟通与链接');menuBody.append(menuGroup);
  const position=()=>{if(!menu.open)return;const rect=menu.querySelector('summary').getBoundingClientRect(),height=menuBody.offsetHeight;menuBody.style.left=Math.max(8,Math.min(rect.right-224,window.innerWidth-232))+'px';menuBody.style.top=Math.max(8,Math.min(rect.bottom+4,window.innerHeight-height-8))+'px';};
  menu.addEventListener('toggle',position);
  menu.addEventListener('click',event=>{if(event.target.closest('button'))menu.open=false;});
 }
 let reactions=object.interactions||[],busy=false;
 const status=document.createElement('span');status.setAttribute('role','status');
 const changed=next=>{reactions=next;object.interactions=next;draw();};
 const open=(mode,anchor)=>openObjectInteractions({modal,api,object,personId,href,onChanged:changed,mode,anchor});
 function draw(){bar.replaceChildren();if(menuGroup){menuGroup.replaceChildren();const label=document.createElement('small');label.textContent='沟通与链接';menuGroup.append(label);}
  for(const [kind,label,icon] of [['like','点赞','like'],['follow','关注','notification'],['favorite','收藏',(directCommunication||compactList)?'bookmark':'brand'],['comment','评论与回复','comment'],['share','分享／转发','shared'],...((directCommunication||compactList)?[['mention','@成员','at']]:[]),['copy','复制链接','link']]){
   const button=document.createElement('button');button.type='button';button.className='miwa-object-icon-action';button.dataset.interaction=kind;button.title=label;button.setAttribute('aria-label',label);
   const glyph=document.createElement('span');glyph.dataset.icon=icon;button.append(glyph);
   if(['like','follow','favorite'].includes(kind)){
    const active=reactions.some(r=>r.person_id===personId&&r.reaction_type===kind);button.setAttribute('aria-pressed',String(active));const count=reactions.filter(r=>r.reaction_type===kind).length;if(count)button.append(document.createTextNode(String(count)));
    button.disabled=busy;button.onclick=async()=>{if(busy)return;busy=true;draw();try{await api('/reactions/'+kind,'PUT',{active:!active});const next=reactions.filter(r=>!(r.person_id===personId&&r.reaction_type===kind));if(!active)next.push({person_id:personId,reaction_type:kind});changed(next);}catch(e){status.textContent=e.message;}finally{busy=false;draw();}};
   }else if(kind==='copy')button.onclick=async()=>{try{await navigator.clipboard.writeText(new URL(href,location.href).href);status.textContent='已复制';}catch{status.textContent='复制未获浏览器许可，请打开商品后从地址栏复制。';}};
   else button.onclick=()=>open(kind,button);
   if(menuGroup&&(kind==='copy'||(compactList&&['comment','share','mention'].includes(kind))||(!directCommunication&&kind==='share'))){button.append(document.createTextNode(label));menuGroup.append(button);}else bar.append(button);
  }if(directCommunication&&menu)bar.append(menu);bar.append(status);renderSemanticIcons(host);
 }draw();
}
