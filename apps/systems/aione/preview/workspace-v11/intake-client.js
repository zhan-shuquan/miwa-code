import {mountDiscoveryChannels} from './discovery-channels.js';
import { mountDiscoveryWorkspace } from "./discovery-workspace.js";
import { createObjectWorkspace } from "../../js/components/universal-workspace.js";
import {applyProcurementObservation} from "./procurement-observation.js";
import { receiveBrowserHandoff } from "./browser-handoff.js";
import { bindFileIntake, fileBase64 } from "../../js/components/file-intake.js";
import { channels } from "./channels.js";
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
const names = {
  pending: "待入池",
  searching: "查找中",
  candidate: "待确认采购来源",
  confirmed: "已确认采购来源",
  pooled: "已入测试选品池",
  "not-found": "未找到",
};
const api = async (path, options = {}) => {
  let r;
  try {
    r = await fetch((formal ? '/api/v1/discovery/workspace/' : '/__intake/') + path, {
      ...options,
      headers: {
        ...(formal ? {'x-aione-request':'1'} : {}),
        ...(options.body instanceof FormData
          ? {}
          : { "content-type": "application/json" }),
        ...options.headers,
      },
    });
  } catch {
    throw Error("网络连接失败，尚未确认保存。请保持内容并重试。");
  }
  const b = await r.json();
  if (!r.ok)
    throw Object.assign(Error(b.error || "请求失败"), { status: r.status });
  return b;
};
export async function mountPersistentDiscovery(root, { scope, modal }) {


  let collection, channelModule;
  let me,
    rows = [];
  const host = root.querySelector("[data-discovery-content]");
  const bar = document.createElement("div");
  bar.className = "pw-card";
  bar.setAttribute("data-intake-account", "");
  host.before(bar);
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
    try {
      const mode=await api("mode");
      me = await api("me");
      const result = await api("sources");
      rows = result.records;
      if (!root.contains(host)) return;
      bar.hidden=mode.production!==false;root.querySelectorAll(".pw-notice").forEach(el=>el.hidden=mode.production!==false);
      bar.innerHTML = `<span>真实隔离测试 · ${esc(me.name)} · 服务端保存</span> <button data-refresh>刷新</button> <button data-credential>手机分享授权</button> <button data-logout>退出</button><small>选品池及工作台使用同一隔离数据库；不会提交生产ERP。</small>`;
      bar.querySelector("[data-refresh]").onclick = () => load();
      bar.querySelector("[data-logout]").onclick = async () => {
        await api("logout", { method: "POST", body: "{}" });
        me = null;
        rows = [];
        login();
        draw();
      };
      bar.querySelector("[data-credential]").onclick = credentials;

      draw();
      await receiveBrowserHandoff({modal,api,command,rows,me,reload:load});
    } catch (e) {
      if (e.status === 401) {
        me = null;
        rows = [];
        login();
        draw();
      } else {
        bar.hidden=false;
        bar.textContent = e.message;
      }
    }
  }
  function draw() {
    if(!me){host.replaceChildren();collection=null;channelModule?.remove();channelModule=null;return;}
    if(!channelModule){channelModule=document.createElement("div");channelModule.dataset.discoveryChannels="";host.before(channelModule);mountDiscoveryChannels(channelModule,{modal,onAdd:()=>add()});}
    if(!collection) collection=mountDiscoveryWorkspace({root,host,me,modal,command,reload:load,
      submit:(text,key)=>api('sources',{method:'POST',headers:{'idempotency-key':key},body:JSON.stringify({text})}),
      fetchRecords:async()=>(await api('sources')).records,
    });
    collection.setItems(rows);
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
        if(!result.ok)throw Error(result.results?.map(x=>x.error).filter(Boolean).join("；")||"未保存");
        status.textContent="已添加";await load();d.close();
      }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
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
