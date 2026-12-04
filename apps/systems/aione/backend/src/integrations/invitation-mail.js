import {OAuth2Client} from 'google-auth-library';

const fail=message=>Object.assign(Error(message),{status:503});
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function invitationMessage({name,memberId,email,token,expiresAt}, {from,origin}) {
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)||!/^https:\/\//.test(origin)||/[\r\n]/.test(from+email)||!/^[-a-zA-Z0-9.!#$%&'*+/=?^_`{|}~]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email))throw fail('邀请邮件参数无效');
  const url=new URL('/employee-activation.html',origin);url.hash='invite='+token;
  const deadline=new Date(expiresAt).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo',hour12:false});
  const subject=`美和AIONE｜${name}（${memberId}）账号开通邀请`;
  const html=`<p>${escape(name)}，你好：</p><p>欢迎使用美和AIONE一体化工作平台。</p><p>员工编号：${escape(memberId)}<br>登录邮箱：${escape(email)}</p><p><a href="${escape(url.href)}">设置密码并进入AIONE</a></p><p>邀请24小时有效，截止${escape(deadline)}（日本时间）。请勿转发此链接。</p><p>点击链接，设置你自己的密码，即可进入平台。无需另发核验邮件，也无需向管理员提供密码。</p><p>美和商会</p>`;
  return ['From: '+from,'To: '+email,'Subject: =?UTF-8?B?'+Buffer.from(subject).toString('base64')+'?=','MIME-Version: 1.0','Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',''+Buffer.from(html).toString('base64').match(/.{1,76}/g).join('\r\n')].join('\r\n');
}
export function createInvitationMailer({credentials=process.env.AIONE_INVITATION_GMAIL_CREDENTIALS,from=process.env.AIONE_INVITATION_MAIL_FROM||'info@miwa-happyhouse.com',origin='https://aione.miwa-happyhouse.com',fetchImpl=fetch,authClient}={}) {
  let config;try{config=JSON.parse(credentials||'{}');}catch{config={};}
  const ready=!!(config.client_id&&config.client_secret&&config.refresh_token);
  const client=authClient||new OAuth2Client(config.client_id,config.client_secret);
  client.setCredentials({refresh_token:config.refresh_token});
  return {ready,async send(data){
    if(!ready)throw fail('自动发信尚未配置，请联系平台管理员');
    let access,timer;try{access=(await Promise.race([client.getAccessToken(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),10000);})])).token;}catch{throw Object.assign(fail('美和发信邮箱授权已失效，请管理员重新连接'),{definitive:true});}finally{clearTimeout(timer);}
    if(!access)throw fail('美和发信邮箱授权已失效');
    const raw=Buffer.from(invitationMessage(data,{from,origin})).toString('base64url');
    // No automatic retries: a timeout may mean Gmail accepted the message.
    const response=await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/'+encodeURIComponent(from)+'/messages/send',{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({raw}),signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Object.assign(fail('邮件发送失败，请检查发信邮箱配置'),{definitive:true});
    const result=await response.json();if(!result.id)throw fail('邮件发送结果待核实');
    return {id:result.id};
  }};
}
