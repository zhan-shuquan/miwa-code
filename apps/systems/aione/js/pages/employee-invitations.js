import {aioneApi} from '../services/aione-api-client.js';
const base='/api/v1/employee-invitations';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const states={preparing:'发送结果待核实',sending:'发送结果待核实',sent:'已发送',failed:'发送失败',unknown:'发送结果待核实'};
export async function initEmployeeInvitations(host){
  if(!document.getElementById('selection-workspace-css')){const l=document.createElement('link');l.id='selection-workspace-css';l.rel='stylesheet';l.href='./css/pages/selection-workspace.css';document.head.append(l);}
  host.innerHTML='<section class="sw"><h1>员工账号邀请</h1><p role="status">正在读取员工账号…</p></section>';
  let data;try{data=await aioneApi(base);}catch(e){host.querySelector('[role=status]').textContent=e.message;return;}
  host.innerHTML=`<section class="sw"><header class="sw-heading"><div><small>人才之家</small><h1>员工账号邀请</h1></div><button data-refresh>刷新状态</button></header><p>在职员工自动显示，无需逐人配置。发送24小时专属邀请，员工点击邮件、设置密码即可进入美和AIONE。</p><p role="status" aria-live="polite">${data.mailReady?'':'自动发信尚未连接，请平台管理员完成邮箱配置。'}</p><section class="sw-card">${data.employees.map(e=>`<article class="sw-heading"><div><h2>${esc(e.name)} · ${esc(e.memberId)}</h2><p>${esc(e.email||'ERP尚未填写登录邮箱')}</p><p>${e.accountOpened||e.passwordSet?'账号已开通':!e.loginEnabled?'登录已停用，请在ERP确认是否允许开通':!e.email?'请在ERP补充登录邮箱':states[e.delivery?.state]||'尚未发送邀请'}${e.lastLoginAt?' · 最近登录 '+esc(new Date(e.lastLoginAt).toLocaleString()):''}</p></div><button data-member="${esc(e.memberId)}" ${!data.mailReady||e.accountOpened||e.passwordSet||!e.loginEnabled||e.status!=='Active'||!e.email?'disabled':''}>${e.accountOpened||e.passwordSet?'账号已开通':e.delivery?'重发邀请':'发送邀请'}</button></article>`).join('')||'<p>暂无待邀请员工</p>'}</section></section>`;
  host.querySelector('[data-refresh]').onclick=()=>initEmployeeInvitations(host);
  host.querySelectorAll('[data-member]').forEach(button=>button.onclick=async()=>{
    const e=data.employees.find(e=>e.memberId===button.dataset.member);
    if(e.delivery&&!confirm(`重发给 ${e.name}（${e.email}）？旧邀请链接将失效。`))return;
    const status=host.querySelector('[role=status]');button.disabled=true;status.textContent='正在发送，请勿关闭页面…';
    try{
      const result=await aioneApi(base+'/send',{method:'POST',body:JSON.stringify({memberId:e.memberId,requestId:crypto.randomUUID(),resend:!!e.delivery})});
      await initEmployeeInvitations(host);
      host.querySelector('[role=status]').textContent=result.state==='sent'?`已发送至 ${result.email}，24小时有效。请员工查看收件箱或垃圾邮件。`:'发送结果待核实，请刷新状态后再决定是否重发。';
    }catch(error){status.textContent=error.message+' 请点击“刷新状态”核对。';}
  });
}
