const origin='https://aione.miwa-happyhouse.com';
async function api(path,body,token){const r=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'请求失败'),{status:r.status});return data;}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 (async()=>{
  if(sender.url!==chrome.runtime.getURL('popup.html')){reply(null);return;}
  if(message.type==='authorize-device'){
   const pair=await api('/api/v1/devices/start',{kind:'pc',label:'我的PC浏览器'});
   if(new URL(pair.verification_uri).origin!==origin)throw Error('授权地址不可信');
   await chrome.storage.local.set({pair});await chrome.tabs.create({url:pair.verification_uri});reply({ok:true});return;
  }
  if(message.type==='device-status'){
   const saved=await chrome.storage.local.get(['pair','device']);
   if(saved.pair){let result;try{result=await api('/api/v1/devices/exchange',{device_code:saved.pair.device_code});}catch(e){if(e.status===410)await chrome.storage.local.remove('pair');throw e;}
    if(result.access_token){await chrome.storage.local.set({device:result});await chrome.storage.local.remove('pair');reply({authorized:true});return;}
   }reply({authorized:!!saved.device});return;
  }
  if(message.type==='manage-devices'){await chrome.tabs.create({url:origin+'/device-authorization.html'});reply({ok:true});return;}
  if(message.type==='add-discovery'){
   const url=new URL(message.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('请在商品网页添加');
   if(JSON.stringify(message).length>48000)throw Error('商品资料过大');
   const {device}=await chrome.storage.local.get('device');if(!device)throw Error('请先点击个人账号授权');
   try{await api('/api/v1/discovery/sources',{text:url.href,requestId:crypto.randomUUID()},device.access_token);}catch(e){if(e.status===401){await chrome.storage.local.remove('device');throw Error('设备授权已失效，请点击个人账号授权重新连接');}throw e;}
   reply({ok:true});return;
  }
  reply(null);
 })().catch(e=>reply({error:e.message}));return true;
});
