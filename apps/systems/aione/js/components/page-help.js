const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Shared structured flow renderer. Content and video publication state belong to each page.
export function openPageHelp({modal,content,kind='guide'}){
  const d=modal(kind==='videos'?'视频教程':'操作指南'),host=d.querySelector('[data-dialog-body]');host.classList.add('miwa-page-help');
  if(kind==='videos'){
    host.innerHTML='<p>正式教程须在实际功能验收通过后录制。以下教程均待录制。</p>';
    for(const video of content.videos){const article=document.createElement('article');article.innerHTML=`<h3>${esc(video.title)} · ${esc(video.duration)}秒</h3><p>${esc(video.script)}</p>`;
      if(video.status==='published'&&video.src){const player=document.createElement('video');player.controls=true;player.preload='metadata';player.src=video.src;if(video.captions){const track=document.createElement('track');track.kind='captions';track.srclang='zh';track.label='中文字幕';track.src=video.captions;track.default=true;player.append(track);}article.append(player);}else{const label=document.createElement('p');label.textContent='待录制';article.append(label);}host.append(article);
    }return;
  }
  const flow=content.flow, width=600, cell=width/3;
  host.innerHTML=`<svg viewBox="0 0 ${width} ${flow.length*100+20}" role="img" aria-label="${esc(content.flowLabel||'完整业务流程图')}"><defs><marker id="help-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8" fill="currentColor"/></marker></defs>${flow.map((row,i)=>{
    const centers=row.length===3?[100,300,500]:row.length===2?[155,445]:[300];const next=flow[i+1];const nc=next?.length===3?[100,300,500]:next?.length===2?[155,445]:[300];
    return row.map((node,j)=>{const x=centers[j],y=i*100+10;const arrows=next?nc.map(n=>`<path d="M${x} ${y+60} L${n} ${y+96}" fill="none" stroke="currentColor" marker-end="url(#help-arrow)"/>`).join(''):'';return `${arrows}<rect x="${x-90}" y="${y}" width="180" height="60" rx="8" class="${row.length===1?'is-core':''}"/><text x="${x}" y="${y+25}" text-anchor="middle">${node.split('|').map((line,k)=>`<tspan x="${x}" dy="${k?20:0}">${esc(line)}</tspan>`).join('')}</text>`;}).join('');}).join('')}</svg>`;
  for(const section of content.sections){const article=document.createElement('article');article.innerHTML=`<h3>${esc(section.title)}</h3><p>${esc(section.text)}</p>`;host.append(article);}
  const version=document.createElement('p');version.textContent='版本：'+content.version;host.append(version);
}
