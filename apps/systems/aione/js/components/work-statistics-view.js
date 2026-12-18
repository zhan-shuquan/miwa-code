// Presentation of the existing work-summary API; no local counts or stored facts.
const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels = {'source.submitted':'发现商品','discovery.claim':'认领','discovery.unclaim':'取消认领','discovery.candidate':'关联同款','discovery.intake-completed':'资料入池关联','discovery.delete':'筛选删除','pool-collect':'资料入池','source-found':'找到货源','entry-complete':'资料录入完成','confirm-selection':'确认选品','market-completed':'市场调研完成','sample-purchased':'样品采购','sample-received':'样品到样','sample-tested':'样品检查','sample-completed':'样品测试完成','submit_completion':'提交工作成果','work_completion':'工作完成'};
export function workStatisticsRange(range, now=new Date()) {
  const date=new Date(now.getTime()+9*3600000), end=new Date(date);
  end.setUTCHours(0,0,0,0);end.setUTCDate(end.getUTCDate()+1);
  date.setUTCHours(0,0,0,0);
  if(range==='week')date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
  else if(range==='year')date.setUTCMonth(0,1);
  else date.setUTCDate(1);
  return {from:date.toISOString().slice(0,10),to:end.toISOString().slice(0,10)};
}
export function workStatisticsHtml(data) {
  const seconds=data.time?.effectiveWorkSeconds;
  const time=seconds==null?'未采集':`${Number(seconds)} 秒（已采集部分）`;
  return `<details><summary>工作成果统计 · ${escape(data.personId)} · 日本时间</summary><p>日期 ${escape(data.range.from||'全部')} 至 ${escape(data.range.to||'不限')}（结束日不含）。按本区人员和日期汇总，不随下方任务搜索条件变化。</p><p>有效成果 ${Number(data.results.resultCount)} · 人工有效工时：${escape(time)}。业务历时不计作人工工时。</p><p>负责人任务：${Number(data.work.total)}；已完成 ${Number(data.work.completed)}。任务数与成果数不可相加。</p><table><thead><tr><th>业务日期</th><th>业务类型</th><th>有效成果</th><th>本人操作</th><th>提交归属</th><th>系统执行</th></tr></thead><tbody>${data.groups.map(g=>`<tr><td>${escape(g.businessDate)}</td><td>${escape(labels[g.businessType]||g.businessType)}</td><td>${Number(g.validOutcomes)}</td><td>${Number(g.humanOutcomes)}</td><td>${Number(g.submittedOutcomes)}</td><td>${Number(g.systemOutcomes)}</td></tr>`).join('')||'<tr><td colspan="6">本范围暂无工作事实</td></tr>'}</tbody></table><p>操作人员、负责人、提交归属和系统执行分别记录；同一成果可能具有多种归属，列间不可相加。已排除明确标记的非业务记录，不删除历史。</p></details>`;
}
export function createWorkStatisticsView(host, api) {
  let serial=0,lastKey='';
  return async (personId,range,{refresh=false}={})=>{
    const dates=workStatisticsRange(range), key=JSON.stringify([personId,dates]);
    if(!refresh&&lastKey===key)return;
    lastKey=key;const request=++serial;
    if(!personId){host.textContent='工作统计需要登录身份';return;}
    host.textContent='正在读取工作成果统计…';
    try {
      const data=await api(`/api/v1/people/${encodeURIComponent(personId)}/work-summary?${new URLSearchParams(dates)}`);
      if(request===serial)host.innerHTML=workStatisticsHtml(data);
    } catch {if(request===serial){lastKey='';host.textContent='工作成果统计暂时无法读取，请刷新重试；未显示估算数据。';}}
  };
}
