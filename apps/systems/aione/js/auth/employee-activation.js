// No persistence, analytics, or third-party resources on credential entry pages.
const token=new URLSearchParams(location.hash.slice(1)).get('invite')||'';
history.replaceState(null,'',location.pathname);
const form=document.querySelector('form'),status=document.querySelector('[role=status]'),intro=document.querySelector('[data-intro]');
async function request(path,body){
  const response=await fetch('/api/v1/auth/activation/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','x-aione-request':'1'},body:JSON.stringify(body)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.message||'邀请暂不可用，请联系管理员');
  return result;
}
try{
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('请使用管理员发给您本人的有效激活邀请。');
  const info=await request('info',{token});
  form.elements.memberId.value=info.memberId;
  form.elements.email.value=info.email;
  intro.textContent=`美和邀请您使用本邮箱加入平台。邀请有效期至 ${new Date(info.expiresAt).toLocaleString()}。`;
  form.hidden=false;
}catch(error){intro.textContent='邀请暂不可用';status.textContent=error.message;}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(form.elements.newPassword.value!==form.elements.confirmation.value){status.textContent='两次输入的密码不一致';return;}
  const button=form.querySelector('button');button.disabled=true;status.textContent='正在安全提交…';
  try{
    const result=await request('complete',{token,memberId:form.elements.memberId.value,email:form.elements.email.value,newPassword:form.elements.newPassword.value});
    form.reset();form.hidden=true;intro.textContent='密码已设置';
    if(result.signedIn){status.textContent='正在进入美和AIONE…';location.replace('/#/company');return;}
    status.textContent='请使用员工编号或已核验邮箱和刚设置的密码登录。业务权限保持不变。';
    document.querySelector('[data-login]').hidden=false;
  }catch(error){status.textContent=error.message+'。如果刚才已提交但未收到结果，请先尝试登录；无法登录时联系管理员核查邀请。';document.querySelector('[data-login]').hidden=false;}
  finally{form.elements.newPassword.value='';form.elements.confirmation.value='';button.disabled=false;}
});
