import {resolveEmployeeLogin} from '../auth/employee-login.js';
window.AIONE_SELECTION_PREVIEW=true;
const $=id=>document.getElementById(id), status=$('status');
let page=1, busy=false;
const text=(tag,value,className)=>{const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;return el;};
async function load(target=1){
  if(busy)return;busy=true;$('refresh').disabled=true;$('previous').disabled=true;$('next').disabled=true;
  // Clear prior account data before any request, including expired-session errors.
  $('items').replaceChildren();$('previous').hidden=true;$('next').hidden=true;$('page').textContent='';status.textContent='正在读取正式后台…';
  try{
    let response=await fetch('/api/v1/discovery/submissions?page='+target,{cache:'no-store'});
    if(response.status===401){$('identity').textContent='请重新登录';await resolveEmployeeLogin();response=await fetch('/api/v1/discovery/submissions?page='+target,{cache:'no-store'});}
    const data=await response.json();if(!response.ok)throw Error(data.error||'读取失败，请稍后刷新');
    $('identity').textContent='当前账号：'+data.identity.displayName+'（'+data.identity.personId+'）';page=data.page;
    for(const item of data.items){
      const card=text('article','','discovery-item');
      card.append(text('h3',item.text.split('\n')[0]||'商品分享'));
      card.append(text('p','已接收 · '+new Date(item.receivedAt).toLocaleString('zh-CN',{timeZoneName:'short'}),'receipt'));
      try{const url=new URL(item.url);if(['https:','http:'].includes(url.protocol)){const link=text('a','打开原商品');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}}catch{}
      const detail=text('details','');detail.append(text('summary','查看提交内容与编号'),text('p',item.text),text('p','商品记录：'+item.recordId,'receipt'),text('p','提交编号：'+item.id,'receipt'));card.append(detail);$('items').append(card);
    }
    status.textContent=data.items.length?'正式后台已接收，共 '+data.total+' 次提交。':'还没有提交记录。分享商品后，点击“刷新”查看。';
    $('page').textContent='第 '+page+' 页';$('previous').hidden=page<=1;$('next').hidden=page*data.pageSize>=data.total;
  }catch(e){status.textContent=e.message||'暂时无法读取，请点击刷新重试';}
  finally{busy=false;$('refresh').disabled=false;$('previous').disabled=false;$('next').disabled=false;}
}
$('refresh').onclick=()=>load(1);$('previous').onclick=()=>load(page-1);$('next').onclick=()=>load(page+1);
try{await resolveEmployeeLogin();await load();}catch(e){status.textContent=e.message;$('refresh').disabled=false;}
