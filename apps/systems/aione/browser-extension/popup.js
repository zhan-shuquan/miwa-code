import {captureVisibleProduct} from './capture.js';
import {captureOpportunityMetadata} from './opportunity-metadata.js';
// Other procurement workflows retain their confirmed environment and payload.
const origin='https://miwa-office.taild44d46.ts.net:8443';
const authStatus=document.querySelector('#auth-status'),sendStatus=document.querySelector('#send-status');
const sendButton=document.querySelector('[data-action=discovery]'),authorize=document.querySelector('#authorize');
let authorized=false,validPage=false,sending=false,checking=false,poll;
function update(){sendButton.disabled=!authorized||!validPage||sending;authorize.disabled=sending;}
async function message(body){const r=await chrome.runtime.sendMessage(body);if(r?.error)throw Error(r.error);if(!r)throw Error('插件暂时无法响应，请重新打开');return r;}
async function check(){
 if(checking)return;checking=true;
 try{const r=await message({type:'device-status'});authorized=r.authorized===true;authStatus.textContent=authorized?'此浏览器已完成个人授权':r.pending?'请在授权网页用本人账号登录并确认，再回到商品页打开插件':r.expired?'授权已过期，请重新授权':'请先完成个人账号授权';authorize.textContent=authorized?'重新授权 / 更换账号':'个人账号授权';}
 catch(e){authorized=false;authStatus.textContent=e.message;}
 finally{checking=false;update();}
}
authorize.onclick=async()=>{authorize.disabled=true;try{const r=await message({type:'authorize-device'});authorized=false;update();authStatus.textContent='授权网页已打开，请登录本人账号并确认';}catch(e){authStatus.textContent=e.message;}finally{authorize.disabled=false;}};
document.querySelector('#manage').onclick=()=>message({type:'manage-devices'}).catch(e=>authStatus.textContent=e.message);
document.querySelector('#view').onclick=()=>message({type:'view-discovery'}).catch(e=>sendStatus.textContent=e.message);
check();poll=setInterval(check,5500);window.addEventListener('pagehide',()=>clearInterval(poll));
async function start(){
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 const url=new URL(tab?.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('请先打开要发送的商品网页');
 validPage=true;update();document.querySelector('#url').textContent=url.href;
 document.querySelectorAll('[data-action]').forEach(button=>button.onclick=async()=>{
  if(button.dataset.action==='discovery'){
   if(sending)return;sending=true;update();sendStatus.textContent='正在发送…';
   try{const r=await message({type:'add-discovery',url:url.href});if(!r.ok)throw Error('未确认保存成功，请查看我的商品发现');sendStatus.textContent='已发送至商品发现';}
   catch(e){sendStatus.textContent=e.message;await check();}finally{sending=false;update();}return;
  }
  try{
   let observation;try{const result=await chrome.scripting.executeScript({target:{tabId:tab.id},func:/(^|\.)1688\.com$/.test(url.hostname)?captureVisibleProduct:captureOpportunityMetadata});observation=result[0]?.result;}catch{}
   const query=new URLSearchParams({view:'discovery',scope:'all',browserSend:JSON.stringify({action:button.dataset.action,url:url.href,observation})});
   await chrome.tabs.create({url:origin+'/#/product-home?'+query});window.close();
  }catch(e){sendStatus.textContent=e.message;}
 });
}
start().catch(e=>{validPage=false;sendStatus.textContent=e.message;document.querySelectorAll('[data-action]').forEach(b=>b.disabled=true);});
