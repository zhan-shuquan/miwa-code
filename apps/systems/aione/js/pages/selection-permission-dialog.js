// Existing administrator dialog moved without changing permission or writeback rules.
export async function openSelectionPermissions({host,api,load,esc,guarded}){
const current=await api('/grants/current');
      const keys=['research','collect','assign','manage'];
      const labels={research:'选品研究',collect:'收集',assign:'分配',manage:'管理全部'};
      const d=document.createElement('dialog');d.className='sw-text-dialog';
      d.innerHTML='<h2>员工业务权限</h2><p>只修改日常业务权限；账号、权限管理及ERP写入控制保持独立。未激活或离职账号不能在此启用。</p>'+current.employees.map(p=>
        '<p data-person="'+esc(p.memberId)+'">'+esc(p.name)+' · '+esc(p.memberId)+keys.map(k=>'<label><input type="checkbox" data-permission="'+k+'" '+(p.business[k]?'checked ':'')+(!p.editable?'disabled ':'')+'>'+labels[k]+'</label>').join('')+(!p.editable?'（暂不可调整）':'')+'</p>').join('')+
        '<p data-sync-status role="status"></p><button data-save-grants>保存业务权限</button><button data-refresh-grants hidden>检查同步状态</button><button data-close>关闭</button>';
      host.append(d);d.querySelector('[data-close]').onclick=()=>d.remove();
      const status=d.querySelector('[data-sync-status]'),save=d.querySelector('[data-save-grants]'),refresh=d.querySelector('[data-refresh-grants]');
      let requestIds=[];
      const check=async()=>{
        const result=await api('/grants/status','POST',{requestIds});
        const all=result.requests.every(r=>r.status==='synced');
        status.textContent=all?'业务权限已同步生效':result.requests.map(r=>r.memberId+'：'+({queued:'等待同步',applied:'已保存，等待回读',synced:'已生效',rejected:'保存未成功，请关闭后刷新重试',expired:'请求已过期，请关闭后刷新重试'}[r.status]||r.status)).join('；');
        if(all){refresh.hidden=true;await load();}return all;
      };
      refresh.onclick=guarded(check);
      save.onclick=guarded(async()=>{
        const changes=current.employees.filter(p=>p.editable).map(p=>{const row=[...d.querySelectorAll('[data-person]')].find(e=>e.dataset.person===p.memberId);return {memberId:p.memberId,version:p.version,business:Object.fromEntries(keys.map(k=>[k,row.querySelector('[data-permission="'+k+'"]').checked]))};}).filter(p=>keys.some(k=>p.business[k]!==current.employees.find(e=>e.memberId===p.memberId).business[k]));
        if(!changes.length){status.textContent='权限没有变化';return;}
        save.disabled=true;
        try{const result=await api('/grants/requests','POST',{changes});requestIds=result.requestIds;
          if(!requestIds.length){status.textContent='权限没有变化';save.disabled=false;return;}
          status.textContent='已提交，正在等待同步确认';refresh.hidden=false;
          for(let n=0;n<30&&d.isConnected;n++){await new Promise(r=>setTimeout(r,4000));if(!d.isConnected||await check())break;}
        }catch(e){status.textContent=e.message; if(!requestIds.length)save.disabled=false;}
      });
      d.showModal();
}
