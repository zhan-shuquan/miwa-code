import {showActionToast,showOperationFeedback,operationResultSummary} from '../../js/components/action-toast.js';
import {subscribeBusinessSync} from '../../js/services/realtime-business-sync.js';
import {mountDiscoveryChannels} from './discovery-channels.js';
import {mountAsideContent} from '../../js/shell/aside.js';
import { mountDiscoveryWorkspace } from "./discovery-workspace.js";
import { receiveBrowserHandoff } from "./browser-handoff.js";
import {resolveEmployeeLogin} from '../../js/auth/employee-login.js';
const formal = location.hostname !== 'miwa-office.taild44d46.ts.net';
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const date = (v) =>
  new Date(v).toLocaleString("zh-CN", {
    timeZone: "Asia/Tokyo",
    hour12: false,
  });
const api = async (path, options = {}) => {
  let r;
  const timeout = !options.method || options.method === "GET" ? AbortSignal.timeout(20000) : undefined;
  try {
    r = await fetch((formal ? '/api/v1/discovery/workspace/' : '/__intake/') + path, {
      ...options,
      signal: timeout,
      headers: {
        ...(formal ? {'x-aione-request':'1'} : {}),
        ...(options.body instanceof FormData
          ? {}
          : { "content-type": "application/json" }),
        ...options.headers,
      },
    });
  } catch {
    throw Error(timeout?.aborted ? "商品发现加载超时，请重试。" : "网络连接失败，尚未确认保存。请保持内容并重试。");
  }
  const b = await r.json();
  if (!r.ok)
    throw Object.assign(Error(b.error || "请求失败"), { status: r.status });
  return b;
};
export async function mountPersistentDiscovery(root, { scope, modal }) {


  let collection, channelModule, releaseChannels, realtime,syncNotice,syncNoticeTimer,requestVersion=0,appliedVersion=0;
  const clearSyncNotice=()=>{clearTimeout(syncNoticeTimer);syncNoticeTimer=null;syncNotice?.remove();syncNotice=null;};
  async function readRows(){const version=++requestVersion;const result=await api("sources");if(version>=appliedVersion){appliedVersion=version;rows=result.records;}return result;}
  const lifetime=new MutationObserver(()=>{if(!root.isConnected){clearSyncNotice();realtime?.close();releaseChannels?.();lifetime.disconnect();}});
  lifetime.observe(document.body,{childList:true,subtree:true});
  let me,
    rows = [];
  const host = root.querySelector("[data-discovery-content]");
  const bar = document.createElement("div");
  bar.className = "pw-card";
  bar.setAttribute("data-intake-account", "");
  host.before(bar);
  bar.setAttribute("role", "status");
  bar.textContent = "正在加载商品发现…";
  const addButton = root.querySelector("[data-add]");
  addButton.disabled = true;
  const notice = (el, t) => {
    el.textContent = t;
  };
  async function login() {
    if(formal){await resolveEmployeeLogin();await load();return;}
    bar.innerHTML =
      '<form data-login><label>测试访问凭证 <input type="password" autocomplete="off" name="token" required aria-label="测试访问凭证"></label> <button class="pw-primary">登录</button><p role="status"><a href="/device-authorization.html">个人账号登录及设备授权</a> · 仅8443隔离</p></form>';
    const form = bar.querySelector("form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = form.querySelector("button");
      button.disabled = true;
      try {
        await api("login", {
          method: "POST",
          body: JSON.stringify({ token: form.elements.token.value.trim() }),
        });
        await load();
      } catch (e) {
        notice(form.querySelector("[role=status]"), e.message);
      } finally {
        button.disabled = false;
      }
    };
  }
  function authRequired() {
    if (!me) {
      bar.querySelector("input")?.focus();
      return true;
    }
    return false;
  }
  async function load() {
    let loading;
    try {
      bar.hidden = false;
      bar.textContent = "正在加载商品发现…";
      const [mode, account] = await Promise.all([api("mode"), api("me")]);
      if (!root.isConnected) return;
      me = account;
      draw();
      addButton.disabled = false;
      loading = document.createElement("p");
      loading.setAttribute("role", "status");
      loading.textContent = "正在读取商品记录…";
      host.prepend(loading);
      await readRows();
      loading.remove();
      if (!root.isConnected || !root.contains(host)) return;
      bar.hidden=mode.production!==false;root.querySelectorAll(".pw-notice").forEach(el=>el.hidden=mode.production!==false);
      bar.innerHTML = `<span>真实隔离测试 · ${esc(me.name)} · 服务端保存</span> <button data-refresh>刷新</button> <button data-credential>手机分享授权</button> <button data-logout>退出</button><small>选品池及工作台使用同一隔离数据库；不会提交生产ERP。</small>`;
      bar.querySelector("[data-refresh]").onclick = () => load();
      bar.querySelector("[data-logout]").onclick = async () => {
        await api("logout", { method: "POST", body: "{}" });
        realtime?.close();realtime=null;
        me = null;
        rows = [];
        login();
        draw();
      };
      bar.querySelector("[data-credential]").onclick = credentials;

      draw();
      if(formal&&!realtime&&me.role!=="external")realtime=subscribeBusinessSync({
        url:"/api/v1/discovery/workspace/events",
        reconcile:async()=>{await readRows();if(root.isConnected)draw();},
        onStatus:state=>{
          root.dataset.realtime=state;
          if(state==='unauthorized'){clearSyncNotice();realtime?.close();realtime=null;me=null;rows=[];addButton.disabled=true;draw();bar.hidden=false;bar.textContent='登录已失效，请重新登录';return;}
          if(state==='connected'){clearSyncNotice();return;}
          // Routine 45-second SSE rotation is not a business failure. A sustained
          // interruption remains visible without inserting a layout-shifting bar.
          if(!syncNoticeTimer&&!syncNotice)syncNoticeTimer=setTimeout(()=>{syncNoticeTimer=null;if(root.isConnected&&root.dataset.realtime!=='connected')syncNotice=showActionToast({message:'实时同步正在重连，状态可能暂时延迟…',duration:60000});},1500);
        }
      });
      await receiveBrowserHandoff({modal,api,command,rows,me,reload:load});
    } catch (e) {
      if (!root.isConnected) return;
      if (e.status === 401) {
        realtime?.close();realtime=null;addButton.disabled=true;
        me = null;
        rows = [];
        login();
        draw();
      } else {
        bar.hidden=false;
        bar.textContent = e.message;
        const retry = document.createElement("button");
        retry.textContent = "重新加载";
        retry.onclick = () => load();
        bar.append(retry);
      }
    } finally {
      loading?.remove();
    }
  }
  function draw() {
    if(!me){collection?.dispose?.();host.replaceChildren();collection=null;releaseChannels?.();releaseChannels=null;channelModule?.remove();channelModule=null;return;}
    if(!channelModule){channelModule=document.createElement("div");channelModule.dataset.discoveryChannels="";host.before(channelModule);mountDiscoveryChannels(channelModule,{modal,onAdd:()=>add()});releaseChannels=mountAsideContent({element:channelModule,title:'商品发现渠道',key:'discovery-channels',personId:me.personId});}
    if(!collection) collection=mountDiscoveryWorkspace({root,host,me,modal,command,reload:load,
      submit:(text,key)=>api('sources',{method:'POST',headers:{'idempotency-key':key},body:JSON.stringify({text})}),
      fetchRecords:async()=>(await api('sources')).records,
      fetchDeleted:async()=>(await api('sources')).deleted,
      fetchDetail:id=>api('sources/'+encodeURIComponent(id)),
    });
    collection.setItems(rows,{loaded:appliedVersion>0});
  }

  async function command(id, body, key = crypto.randomUUID()) {
    return api("sources/" + id + "/command", {
      method: "POST",
      headers: { "idempotency-key": key },
      body: JSON.stringify(body),
    });
  }
  function add() {
    if(authRequired())return;
    const d=modal("添加机会"),body=d.querySelector("[data-dialog-body]");
    body.innerHTML='<form><label>商品链接<textarea name="text" rows="5" required placeholder="粘贴一个或多个商品链接"></textarea></label><p role="status"></p><button class="pw-primary">添加机会</button></form>';
    const form=body.querySelector("form"),status=body.querySelector("[role=status]"),button=form.querySelector("button");
    let key=crypto.randomUUID(),last;
    form.onsubmit=async e=>{e.preventDefault();button.disabled=true;const text=form.elements.text.value;
      if(text!==last){key=crypto.randomUUID();last=text;}
      try{const result=await api("sources",{method:"POST",headers:{"idempotency-key":key},body:JSON.stringify({text})});
        const summary=operationResultSummary(result.results);
        status.textContent=summary.message;
        // A definite partial response starts a new attempt; network retries retain the existing idempotency key.
        if(summary.failed||!result.results?.length){key=crypto.randomUUID();button.textContent='重新提交';}
        else d.close();
        showOperationFeedback({results:result.results,onView:ids=>{d.close();return collection.openRecords(ids);},onRetry:()=>form.requestSubmit()});
        if(summary.created||summary.duplicate)await load();
      }catch(e){status.textContent=e.message;showOperationFeedback({error:e,onRetry:()=>form.requestSubmit()});}finally{button.disabled=false;}
    };
  }
  async function credentials() {
    if(me?.canonical){location.href='/device-authorization.html';return;}
    const d = modal("手机分享授权"),
      body = d.querySelector("[data-dialog-body]");
    body.innerHTML =
      '<p>仅允许提交来源；不能读取列表或执行选品操作。7天有效，可单独撤销；撤销上级网页登录凭证也会使其失效。请勿共享含凭证的快捷指令。</p><p><a href="/preview/workspace-v11/share-setup.html" target="_blank">iPhone快捷指令配置步骤</a></p><button data-issue>生成手机专用凭证</button><p role="status"></p><div data-tokens></div>';
    body.querySelector("[data-issue]").onclick = async () => {
      try {
        const b = await api("credentials", { method: "POST", body: "{}" });
        const input = document.createElement("input");
        input.type = "password";
        input.readOnly = true;
        input.value = b.token;
        input.setAttribute("aria-label", "手机专用凭证");
        const copy = document.createElement("button");
        copy.textContent = "复制凭证";
        copy.onclick = async () => {
          await navigator.clipboard.writeText(input.value);
          notice(
            body.querySelector("[role=status]"),
            "已复制，请只粘贴至本人快捷指令配置。",
          );
        };
        body.querySelector("[data-tokens]").replaceChildren(input, copy);
        await tokens();
      } catch (e) {
        notice(body.querySelector("[role=status]"), e.message);
      }
    };
    async function tokens() {
      const b = await api("credentials");
      let list = body.querySelector("[data-token-list]");
      if (!list) {
        list = document.createElement("div");
        list.dataset.tokenList = "";
        body.append(list);
      }
      list.innerHTML = "";
      b.credentials
        .filter((c) => c.purpose === "share" && !c.revoked)
        .forEach((c) => {
          const row = document.createElement("p"),
            button = document.createElement("button");
          row.textContent = "分享授权 · " + date(c.expires_at) + " ";
          button.textContent = "撤销";
          button.onclick = async () => {
            await api("credentials", {
              method: "POST",
              body: JSON.stringify({ revoke: c.hash }),
            });
            await tokens();
          };
          row.append(button);
          list.append(row);
        });
    }
    await tokens();
  }
  root.querySelector("[data-add]").onclick = () => add();
  root
    .querySelectorAll("[data-channel]")
    .forEach((b) => (b.onclick = () => add()));
  await load();
}
