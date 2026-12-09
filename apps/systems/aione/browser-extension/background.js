const origin = 'https://aione.miwa-happyhouse.com';
const discoveryUrl = origin + '/preview/workspace-v11/index.html#/product-home?view=discovery';
const jobs = new Map();
// Only extension pages can read the local credential; it is never synced.
const storageReady = chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
async function once(key, fn) {
  if (jobs.has(key)) return jobs.get(key);
  const work = Promise.resolve().then(fn).finally(() => jobs.delete(key));
  jobs.set(key, work);return work;
}
async function api(path, body, token) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
  try {
    const r = await fetch(origin + path, {method:'POST',credentials:'omit',redirect:'error',signal:controller.signal,
      headers:{'content-type':'application/json',...(token ? {authorization:'Bearer '+token} : {})},body:JSON.stringify(body)});
    let data;try {data = await r.json();} catch {throw Error('服务暂时不可用，请稍后重试');}
    if (!r.ok) throw Object.assign(Error(data.error || '请求失败，请稍后重试'), {status:r.status});
    return data;
  } catch(e) {
    if (e.name === 'AbortError' || e instanceof TypeError) throw Error('暂时无法连接AIONE，请检查网络后重试');
    throw e;
  } finally {clearTimeout(timer);}
}
async function status() {
  return once('status', async () => {
    const saved = await chrome.storage.local.get(['pair','device']);
    if (saved.pair) {
      if (Date.now() >= saved.pair.expiresAt) {await chrome.storage.local.remove('pair');return {authorized:false,expired:true};}
      if (saved.pair.nextPollAt > Date.now()) return {authorized:false,pending:true};
      await chrome.storage.local.set({pair:{...saved.pair,nextPollAt:Date.now()+5500}});
      let result;
      try {result = await api('/api/v1/devices/exchange',{device_code:saved.pair.device_code});}
      catch(e) {if (e.status===410 || e.status===401) {const latest=await chrome.storage.local.get('pair');if(latest.pair?.device_code===saved.pair.device_code)await chrome.storage.local.remove('pair');return {authorized:false,expired:true};}throw e;}
      const latest=await chrome.storage.local.get('pair');
      if(latest.pair?.device_code!==saved.pair.device_code)return {authorized:false,pending:true};
      if (result.access_token) {
        if (typeof result.access_token!=='string' || !result.access_token.startsWith('dv_') || !result.device_id || !Number.isFinite(result.expires_in)) throw Error('授权响应无效，请重新授权');
        await chrome.storage.local.set({device:{access_token:result.access_token,device_id:result.device_id,expiresAt:Date.now()+result.expires_in*1000}});
        await chrome.storage.local.remove(['pair','pendingSend']);return {authorized:true};
      }
      if (!['authorization_pending','slow_down'].includes(result.error)) throw Error('授权响应无效，请重新授权');
      return {authorized:false,pending:true};
    }
    if (saved.device?.expiresAt && saved.device.expiresAt<=Date.now()) {await chrome.storage.local.remove('device');return {authorized:false,expired:true};}
    return {authorized:!!saved.device?.access_token};
  });
}
chrome.runtime.onMessage.addListener((message,sender,reply) => {
  (async () => {
    if (sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL('popup.html')) {reply(null);return;}
    await storageReady;
    if (message?.type==='authorize-device') {
      await once('authorize',async () => {
        const pair=await api('/api/v1/devices/start',{kind:'pc',label:'我的PC浏览器'}),url=new URL(pair.verification_uri);
        if (url.origin!==origin || url.pathname!=='/device-authorization.html' || !url.hash || url.username || url.password || typeof pair.device_code!=='string') throw Error('授权地址不可信');
        await chrome.storage.local.remove(['device','pendingSend']);
        await chrome.storage.local.set({pair:{device_code:pair.device_code,expiresAt:Date.now()+Math.min(Number(pair.expires_in)||600,600)*1000,nextPollAt:0}});
        await chrome.tabs.create({url:url.href});
      });reply({ok:true,pending:true});return;
    }
    if (message?.type==='device-status') {reply(await status());return;}
    if (message?.type==='manage-devices') {await chrome.tabs.create({url:origin+'/device-authorization.html'});reply({ok:true});return;}
    if (message?.type==='view-discovery') {await chrome.tabs.create({url:discoveryUrl});reply({ok:true});return;}
    if (message?.type==='add-discovery') {
      const url=new URL(message.url);
      if (!['http:','https:'].includes(url.protocol) || url.username || url.password || url.href.length>12000) throw Error('请在商品网页发送');
      const result=await once('send:'+url.href,async () => {
        const {device,pair,pendingSend}=await chrome.storage.local.get(['device','pair','pendingSend']);
        if (pair || !device?.access_token) throw Error('请先完成个人账号授权');
        if (device.expiresAt && device.expiresAt<=Date.now()) {await chrome.storage.local.remove('device');throw Error('设备授权已失效，请重新授权');}
        const requestId=pendingSend?.url===url.href ? pendingSend.requestId : crypto.randomUUID();
        await chrome.storage.local.set({pendingSend:{url:url.href,requestId}});
        let data;try {data=await api('/api/v1/discovery/sources',{text:url.href,requestId},device.access_token);}
        catch(e) {if (e.status===401) {await chrome.storage.local.remove(['device','pendingSend']);throw Error('设备授权已失效，请点击个人账号授权重新连接');}throw e;}
        if (!Number.isInteger(data.saved) || data.saved<1) throw Error('未确认保存成功，请重试或查看我的商品发现');
        await chrome.storage.local.remove('pendingSend');return {ok:true};
      });reply(result);return;
    }
    reply(null);
  })().catch(e => reply({error:e.message}));return true;
});
