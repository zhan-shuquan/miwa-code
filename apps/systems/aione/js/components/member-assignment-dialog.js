// Object-neutral member selection. Business authorization and transaction remain in the supplied command.
export function openMemberAssignment({anchor,people,records,personId,onAssign}) {
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');dialog.className='miwa-member-popover';
    dialog.innerHTML='<header><strong>分配工作</strong><button type="button" data-close aria-label="关闭">×</button></header><div data-dialog-body></div>';
    document.body.append(dialog);const body=dialog.querySelector('[data-dialog-body]');
    const rect=(anchor||document.activeElement)?.getBoundingClientRect();dialog.showModal();
    dialog.style.left=Math.max(8,Math.min(rect?.left||8,window.innerWidth-328))+'px';
    dialog.style.top=Math.max(8,Math.min(rect?.bottom||80,window.innerHeight-440))+'px';
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{dialog.remove();anchor?.focus();},{once:true});
    body.innerHTML='<p data-context></p><input type="search" aria-label="搜索员工姓名或编号" placeholder="搜索员工姓名或编号，例如86001"><details><summary>补充要求（可选）</summary><label>特殊说明<textarea data-note></textarea></label><label>优先级<select data-priority><option value="">保留原设置</option><option value="normal">普通</option><option value="high">重要</option><option value="urgent">紧急</option><option value="low">低</option></select></label><label>截止时间（本地时间）<input data-due type="datetime-local"></label></details><div data-members></div><p role="status" aria-live="polite"></p>';
    body.querySelector('[data-context]').textContent=`为 ${records.length} 个业务对象选择负责人。选择后自动保存。`;
    const input=body.querySelector('input[type=search]'),list=body.querySelector('[data-members]'),status=body.querySelector('[role=status]');
    const key='miwa-aione:recent-assignees:'+personId;
    let recent=[],busy=false,success=false;
    try{recent=JSON.parse(localStorage.getItem(key)||'[]');}catch{/* optional preference */}
    const name=p=>p.displayName||p.display_name||p.name||p.id;
    const draw=()=>{
      list.replaceChildren();
      const q=input.value.trim().toLowerCase();
      const visible=people.filter(p=>[name(p),p.id,p.employeeId].join(' ').toLowerCase().includes(q)).sort((a,b)=>{const rank=p=>recent.includes(p.id)?recent.indexOf(p.id):1000;return rank(a)-rank(b);});
      for(const person of visible){
        const button=document.createElement('button');button.type='button';const avatar=document.createElement('span');avatar.className='miwa-member-avatar';avatar.textContent=name(person).slice(0,1);button.append(avatar,document.createTextNode(name(person)+' · '+person.id+(records.some(r=>r.owner===person.id)?' · 当前负责人':recent.includes(person.id)?' · 最近使用':'')));button.disabled=busy;
        button.onclick=async()=>{
          if(busy)return;
          const changed=records.filter(r=>r.owner&&r.owner!==person.id);
          if(changed.length&&!confirm(`其中 ${changed.length} 条已有负责人。确认转交给 ${name(person)}？历史贡献将保留。`))return;
          busy=true;input.disabled=true;dialog.querySelector('[data-close]').disabled=true;draw();status.textContent='正在保存负责人及业务任务…';
          try{
            const note=body.querySelector('[data-note]').value.trim(),priority=body.querySelector('[data-priority]').value,due=body.querySelector('[data-due]').value;
            const taskOptions={...(note?{note}:{}),...(priority?{priority}:{}),...(due?{dueAt:new Date(due).toISOString()}:{})};
            await onAssign(person.id,{confirmReassignment:changed.length>0,...(Object.keys(taskOptions).length?{taskOptions}:{})});
            recent=[person.id,...recent.filter(id=>id!==person.id)].slice(0,8);
            try{localStorage.setItem(key,JSON.stringify(recent));}catch{/* preference is optional */}
            success=true;dialog.close();
          }catch(error){status.textContent=error.message;}
          finally{busy=false;input.disabled=false;dialog.querySelector('[data-close]').disabled=false;draw();}
        };
        list.append(button);
      }
      if(!visible.length)list.textContent='没有匹配且具备业务权限的员工。';
    };
    input.oninput=draw;
    dialog.addEventListener('click',event=>{if(busy&&event.target===dialog)event.stopImmediatePropagation();},{capture:true});
    dialog.addEventListener('click',e=>{if(e.target!==dialog||busy)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();});
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
    dialog.addEventListener('close',()=>resolve(success),{once:true});draw();input.focus();
  });
}
