import {captureVisibleProduct} from "./capture.js";
import {captureOpportunityMetadata} from "./opportunity-metadata.js";
// Existing procurement workflows retain their confirmed environment. Discovery
// submission and device management use the canonical gateway in background.js.
const origin='https://miwa-office.taild44d46.ts.net:8443';
async function check(){try{const r=await chrome.runtime.sendMessage({type:'device-status'});document.querySelector('[role=status]').textContent=r?.authorized?'此浏览器已授权':r?.error||'请完成个人账号授权后返回此处';}catch(e){document.querySelector('[role=status]').textContent=e.message;}}
document.querySelector('#authorize').onclick=()=>chrome.runtime.sendMessage({type:'authorize-device'}).then(r=>{if(r?.error)document.querySelector('[role=status]').textContent=r.error;});
document.querySelector('#manage').onclick=()=>chrome.runtime.sendMessage({type:'manage-devices'});
check();setInterval(check,5500);
async function start(){
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 const url=new URL(tab.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('请在商品网页使用');
 document.querySelector('#url').textContent=url.href;
 document.querySelectorAll('[data-action]').forEach(button=>button.onclick=async()=>{
  try{if(button.dataset.action==="discovery"){const reply=await chrome.runtime.sendMessage({type:"add-discovery",url:url.href});if(!reply?.ok)throw Error(reply?.error||"发送失败");document.querySelector('[role=status]').textContent='已发送至商品发现';return;}let observation;try{const result=await chrome.scripting.executeScript({target:{tabId:tab.id},func:/(^|\.)1688\.com$/.test(url.hostname)?captureVisibleProduct:captureOpportunityMetadata});observation=result[0]?.result;}catch{}const query=new URLSearchParams({view:'discovery',scope:'all',browserSend:JSON.stringify({action:button.dataset.action,url:url.href,observation})});await chrome.tabs.create({url:origin+'/#/product-home?'+query});window.close();}catch(e){document.querySelector('[role=status]').textContent=e.message;}
 });
}
start().catch(e=>{document.querySelector('[role=status]').textContent=e.message;document.querySelectorAll('[data-action]').forEach(b=>b.disabled=true);});
