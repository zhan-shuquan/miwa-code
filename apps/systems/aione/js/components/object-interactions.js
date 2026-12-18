// Shared object conversation surface. API adapter enforces object access on every operation.
export async function openObjectInteractions({modal,api,object,personId,href}) {
 const dialog=modal('商品互动 · '+object.selectionNo),host=dialog.querySelector('[data-dialog-body]');
 const status=document.createElement('p');status.setAttribute('role','status');
 const toolbar=document.createElement('div'),thread=document.createElement('div'),form=document.createElement('form');
 toolbar.className='miwa-object-interactions';thread.className='miwa-object-conversation';
 form.innerHTML='<label>评论或分享说明<textarea name="body" maxlength="4000" rows="3" placeholder="填写评论；@提醒请在下方选择成员"></textarea></label><label>@成员／分享给<select name="recipients" multiple aria-label="选择可访问此商品的成员"></select></label><p data-reply></p><button type="submit">发表评论</button><button type="button" data-share>分享／转发</button>';
 host.replaceChildren(toolbar,thread,form,status);let state,reply=null,busy=false,requestId=crypto.randomUUID();
 const name=id=>state.people.find(p=>p.id===id)?.displayName||state.people.find(p=>p.id===id)?.display_name||state.people.find(p=>p.id===id)?.name||id;
 const load=async()=>{state=await api('');draw();};
 function draw(){
  toolbar.replaceChildren();
  for(const [kind,label] of [['like','点赞'],['follow','关注'],['favorite','收藏']]){
   const b=document.createElement('button'),active=state.reactions.some(r=>r.person_id===personId&&r.reaction_type===kind);
   b.type='button';b.textContent=(active?'已':'')+label+' · '+state.reactions.filter(r=>r.reaction_type===kind).length;b.setAttribute('aria-pressed',String(active));
   b.onclick=async()=>{b.disabled=true;try{await api('/reactions/'+kind,'PUT',{active:!active});await load();}catch(e){status.textContent=e.message;b.disabled=false;}};toolbar.append(b);
  }
  const copy=document.createElement('button');copy.textContent='复制链接';copy.onclick=async()=>{try{await navigator.clipboard.writeText(new URL(href,location.href).href);status.textContent='链接已复制，访问仍需原有权限。';}catch{status.textContent='浏览器未允许复制，请从地址栏复制商品链接。';}};toolbar.append(copy);
  const select=form.elements.recipients,selected=[...select.selectedOptions].map(o=>o.value);select.replaceChildren();
  for(const p of state.people){const o=document.createElement('option');o.value=p.id;o.textContent=name(p.id)+' · '+p.id;o.selected=selected.includes(p.id);select.append(o);}
  thread.replaceChildren();
  for(const m of state.messages){const article=document.createElement('article'),heading=document.createElement('strong'),body=document.createElement('p');
   article.dataset.messageId=m.id;heading.textContent=name(m.person_id)+' · '+new Date(m.created_at).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo'})+(m.kind==='share'?' · 分享':'');body.textContent=m.body;
   article.append(heading);if(m.parent_id){const quoted=document.createElement('small');quoted.textContent='回复：'+(state.messages.find(p=>p.id===m.parent_id)?.body||'较早评论');article.append(quoted);}article.append(body);
   if(m.kind==='comment'){const b=document.createElement('button');b.textContent='回复';b.onclick=()=>{reply=m.id;form.querySelector('[data-reply]').textContent='正在回复 '+name(m.person_id);const option=[...select.options].find(o=>o.value===m.person_id);if(option)option.selected=true;form.elements.body.focus();};article.append(b);}
   thread.append(article);
  }
 }
 async function send(kind){if(busy)return;busy=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);status.textContent='正在保存…';
  try{await api('/messages','POST',{kind,body:form.elements.body.value,parentId:kind==='comment'?reply:null,recipients:[...form.elements.recipients.selectedOptions].map(o=>o.value),requestId});requestId=crypto.randomUUID();form.elements.body.value='';reply=null;form.querySelector('[data-reply]').textContent='';status.textContent='已保存。被提醒成员可在现有通知入口查看；不会创建任务或扩大权限。';await load();window.dispatchEvent(new CustomEvent('aione:work-items-changed'));}
  catch(e){status.textContent=e.message;}finally{busy=false;form.querySelectorAll('button').forEach(b=>b.disabled=false);}}
 form.onsubmit=e=>{e.preventDefault();send('comment');};form.querySelector('[data-share]').onclick=()=>send('share');
 try{await load();}catch(e){status.textContent=e.message;form.querySelectorAll('button').forEach(b=>b.disabled=true);}
 return dialog;
}
