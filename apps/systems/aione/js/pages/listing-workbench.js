// 商品上市工作台：已确认的上市流程原型接入真实业务。
// 选品及建档沿用现有选品录入；美工、文案、预检、发布与核实由ERP现有程序执行。
import {aioneApi,aioneImageBlobUrl} from '../services/aione-api-client.js';

const BASE='/api/v1/selection-workspace';
const GROUPS=[['发现与筛选',0,1],['同款与选品',2,3],['商品建档',4,4],['SKU与定价',5,5],['美工制作',6,7],['商品文案',8,8],['商品上架',9,9],['结果验证',10,10]];
const VIEWS={all:['全部',()=>true],need:['需要我处理',s=>['you','bad'].includes(s.state)],run:['执行中',s=>s.state==='sys'],bad:['异常',s=>s.state==='bad'],done:['已完成',s=>s.state==='ok']};
const TYPES={white:'白底图',sku:'SKU图',main:'主图',detail:'详情图'};
const SHOTS={white:'白底图',sku:'SKU图',main:'主图',pain:'主图',detail:'详情图'};
const COPY={title:['日文商品名称（SEO标题）',127],catch_copy:['宣传短语',87],pc_description:['PC端商品说明',0],mobile_description:['手机端商品说明',0],sales_description:['PC端销售说明（卖点）',0]};
const AIDS={info:'商品资料',images:'图片成果',profit:'利润分析',advice:'系统建议',issues:'异常信息',talk:'讨论与历史'};
const LISTING={Queued:'等待执行',Preparing:'准备中',Analyzing:'分析中',Prepared:'预检通过',WaitingData:'资料待补齐',Review:'待核对',Retry:'等待自动重试',Publishing:'上架中',Succeeded:'上架成功',Failed:'上架失败'};
const DECISIONS=['商品是否值得经营','SKU如何选择','商品如何定价','图片是否可用','采购金额','合规、测评及推广','其他经营异常'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const yen=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':Math.round(Number(v)).toLocaleString('ja-JP')+' 円';
const when=v=>v?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const api=(path,method='GET',body)=>aioneApi(BASE+path,{method,...(body===undefined?{}:{body:JSON.stringify(body)})});
const read=file=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=()=>no(Error('文件读取失败'));r.readAsDataURL(file);});

/** Keep uploads small enough for one request; ERP stores pictures as JPEG anyway. */
async function uploadable(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('请选择JPG、PNG或WebP图片');
  if(file.size<=1.8e6)return {filename:file.name,base64:await read(file)};
  const image=await createImageBitmap(file),scale=Math.min(1,2000/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
  canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
  const g=canvas.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.92));
  if(!blob)throw Error('图片无法读取');
  return {filename:file.name.replace(/\.\w+$/,'')+'.jpg',base64:await read(blob)};
}

export function mountListingWorkbench(host,{open=null}={}){
  const ui={view:'all',q:'',batch:false,picked:new Set(),sel:open,aid:'',art:'ai',archived:false,edit:{},files:null};
  let board={items:[],steps:[],connection:{}},boot=null,detail=null,talk=null,entryKey='',entryDispose=null,alive=true,timer,panelHtml='',at='',batchDetails=new Map(),covers=new Map(),pictures=new Map(),loadError='';
  host.innerHTML='<div class="lw"><header class="lw-top"></header><div class="lw-grid"><section class="lw-list" aria-label="商品清单"></section><main><div data-head></div><div class="lw-entry" data-entry hidden></div><div data-panel></div></main><aside class="lw-aid" aria-label="辅助资料" hidden></aside></div><div class="lw-toast" role="status"></div></div>';
  const $=s=>host.querySelector(s),top=$('.lw-top'),grid=$('.lw-grid'),list=$('.lw-list'),head=$('[data-head]'),entry=$('[data-entry]'),panel=$('[data-panel]'),aid=$('.lw-aid'),toast=$('.lw-toast');
  let toastTimer;
  const say=(text,bad)=>{clearTimeout(toastTimer);toast.textContent=text;toast.dataset.s=bad?'bad':'ok';toastTimer=setTimeout(()=>toast.textContent='',bad?9000:4000);};
  const guard=fn=>async(...a)=>{try{return await fn(...a);}catch(e){say(e.message||'操作失败',true);}};
  const current=()=>board.items.find(x=>x.id===ui.sel);
  const shown=()=>board.items.filter(x=>VIEWS[ui.view][1](x.stage));

  // ---- pictures: private bytes fetched with the employee's session, once per version ----
  const cover=x=>x.cover?`<img class="lw-th" alt="" data-cover="${esc(x.id)}|${esc(x.cover)}">`:'<span class="lw-th" aria-hidden="true"></span>';
  const picture=(id,asset,sha,alt)=>`<img alt="${esc(alt)}" data-pic="${esc(id)}|${esc(asset)}|${esc(sha)}">`;
  function fill(root){
    root.querySelectorAll('img[data-cover]:not([src])').forEach(async img=>{
      const key=img.dataset.cover,[id,a]=key.split('|');
      if(!covers.has(key))covers.set(key,aioneImageBlobUrl(`${BASE}/records/${encodeURIComponent(id)}/assets/${encodeURIComponent(a)}?size=thumbnail`));
      try{img.src=await covers.get(key);}catch{covers.delete(key);}
    });
    root.querySelectorAll('img[data-pic]:not([src])').forEach(async img=>{
      const key=img.dataset.pic,[id,a,sha]=key.split('|');
      if(!pictures.has(key))pictures.set(key,(async()=>{
        for(let n=0;n<40&&alive;n++){
          const r=await api(`/listing-flow/records/${encodeURIComponent(id)}/images/${encodeURIComponent(a)}?sha256=${sha}`).catch(e=>{if(e.status===503)return {pending:true};throw e;});
          if(r.base64)return 'data:image/jpeg;base64,'+r.base64;
          await new Promise(ok=>setTimeout(ok,2500));
        }
        throw Error('timeout');
      })());
      try{img.src=await pictures.get(key);}catch{pictures.delete(key);}
    });
  }

  // ---- loading ----
  async function load(){
    try{board=await api('/listing-flow/board?'+new URLSearchParams({q:ui.q,archived:String(ui.archived)}));loadError='';}catch(e){loadError=e.status===404?'商品上市自动化尚未在此环境启用':e.message;}
    if(!ui.batch){
      if(!ui.sel||(!current()&&!detail))ui.sel=(shown().find(x=>['you','bad'].includes(x.stage.state))||shown()[0])?.id||null;
      if(ui.sel)await loadDetail();
    }
    draw();
  }
  async function loadDetail(){
    const id=ui.sel;
    try{const d=await api('/listing-flow/records/'+encodeURIComponent(id));if(id===ui.sel){detail=d;takeFiles();}}catch(e){loadError=e.message;}
  }
  async function tick(){
    clearTimeout(timer);if(!alive)return;
    if(!document.hidden)await load();
    const busy=board.items.some(x=>x.stage.state==='sys')||detail?.commands?.some(c=>['queued','processing'].includes(c.status));
    timer=setTimeout(tick,busy?5000:15000);
  }
  async function choose(id){
    if(id===ui.sel&&!ui.batch)return;
    ui.sel=id;ui.batch=false;detail=null;if(viewer.open)viewer.close();talk=null;ui.edit={};ui.files=null;panelHtml='';draw();
    await loadDetail();if(ui.aid==='talk')await loadTalk();draw();
  }
  const command=async(kind,payload={},file,id=ui.sel)=>{
    const r=await api(`/listing-flow/records/${encodeURIComponent(id)}/commands`,'POST',{kind,payload,requestKey:crypto.randomUUID(),...(file?{file}:{})});
    clearTimeout(timer);timer=setTimeout(tick,1500);return r;
  };
  const loadTalk=async()=>{const id=ui.sel;const t=await api('/pool/records/'+encodeURIComponent(id)+'/interactions').catch(()=>null);if(id===ui.sel)talk=t;};

  // ---- picture viewer: compare with the supplier's original, then correct it on the spot ----
  const viewer=document.createElement('dialog');viewer.className='lw-dialog';viewer.setAttribute('aria-label','图片对照与修改');host.firstElementChild.append(viewer);
  let viewSlot='';
  viewer.addEventListener('close',()=>{viewSlot='';viewer.replaceChildren();});
  viewer.addEventListener('keydown',ev=>{if(/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName))return;const b=viewer.querySelector(ev.key==='ArrowLeft'?'[data-dir=prev]':ev.key==='ArrowRight'?'[data-dir=next]':'#none');if(b){ev.preventDefault();b.click();}});
  const openViewer=body=>{viewer.innerHTML=body;if(!viewer.open)viewer.showModal();};
  const cardAt=slot=>{const c=detail?.state?.cards.find(c=>c.slot===slot);if(!c)throw Error('图片已有变化，请重新打开');return c;};
  const renamed=c=>{const v=(ui.edit['l:'+c.asset]??'').trim();return c.type==='sku'&&v&&v!==(c.option||'')?v:'';};
  const settle=c=>{delete ui.edit['i:'+c.asset];delete ui.edit['l:'+c.asset];viewer.close();};
  function showCard(slot){
    const e=detail.state,cards=Object.keys(TYPES).flatMap(t=>e.cards.filter(c=>c.type===t)),n=cards.findIndex(c=>c.slot===slot);if(n<0)return;
    const c=cards[n],editable=detail.stage.index===7&&detail.stage.state!=='sys'&&!detail.record.archived;
    const others=[...(c.sources||[]).map((v,i)=>({key:'s'+i,name:'供应商原图'+(c.sources.length>1?' '+(i+1):''),...v})),...c.versions.slice(1).map((v,i)=>({key:'v'+i,name:'历史版本 '+v.at.slice(5,16),old:true,...v}))];
    const right=others.find(o=>o.key===ui.against)||others[0];
    viewSlot=slot;
    const nav=(dir,label,to)=>act('step',label,'',`data-dir="${dir}" data-slot="${esc(cards[to]?.slot||'')}"`,!cards[to]);
    openViewer(`<div class="row"><h2 class="push">${esc(TYPES[c.type])}${c.sku?'：'+esc(spec(e,c.sku)):c.subtype||c.topic?'：'+esc(c.subtype||c.topic):''} <small>${n+1} / ${cards.length} · ${esc(c.filename)}</small></h2>${nav('prev','上一张',n-1)}${nav('next','下一张',n+1)}${act('closeView','关闭')}</div>
      <div class="lw-pair"><figure><figcaption>当前图片 · ${c.manual?'人工':'AI'} · ${esc(c.approved?'已确认':c.review)}</figcaption>${picture(ui.sel,c.asset,c.sha256,'当前图片')}</figure>
      ${right?`<figure><figcaption>${others.length>1?`<select data-change="against" aria-label="对照图片">${others.map(o=>`<option value="${o.key}" ${o===right?'selected':''}>${esc(o.name)}</option>`).join('')}</select>`:esc(right.name)}</figcaption>${picture(ui.sel,right.asset,right.sha256,right.name)}</figure>`:'<p class="mute">没有可对照的原图或历史版本。</p>'}</div>
      ${c.stale?note('bad','规格名已修改，但这张图片还是修改前的。请重新生成、替换图片，或改回规格名。'):''}
      ${editable?`${c.renamable?`<label class="lw-field"><span>日文规格名（楽天选项名，也印在图上）</span><input data-edit="l:${esc(c.asset)}" lang="ja" maxlength="32" value="${esc(ui.edit['l:'+c.asset]??c.option??'')}"></label>`:''}
      ${c.revisable?`<label class="lw-field"><span>修改要求（留空则按原要求重做）</span><textarea rows="2" maxlength="500" data-edit="i:${esc(c.asset)}" placeholder="例：前框是不透明的近黑色，后侧一层是透明材质，按供应商原图还原">${esc(ui.edit['i:'+c.asset]||'')}</textarea></label>`:'<p class="mute">这张图片不是AI制作的，请上传替换。</p>'}
      <div class="row">${c.revisable?act('regenerate','重新生成这一张','go','',busyWith('image_revise','design_remake')):''}<label class="btn">上传替换<input class="hide" type="file" accept="image/jpeg,image/png,image/webp" data-file="replace" data-asset="${esc(c.asset)}"></label>${c.type==='sku'&&c.renamable?act('rename','只改规格名，不改图片'):''}${right?.old?act('restore','恢复右侧版本','',`data-asset="${esc(c.asset)}" data-v="${esc(right.asset)}"`):''}${c.revisable?'<small>重新生成会产生一张图的AI费用，旧图保留。</small>':''}</div>`:''}`);
    fill(viewer);
  }

  // ---- list ----
  function drawTop(){
    const c=board.connection;
    top.innerHTML=`<h2 class="push">商品上市</h2>${loadError?`<span class="st" data-s="bad">${esc(loadError)}</span>`:c.online?'':`<span class="st" data-s="bad">ERP连接中断${c.lastSeen?'，最后同步 '+when(c.lastSeen):''}；操作会保留并在恢复后执行</span>`}
      <button data-act="mode" data-v="" class="${ui.batch?'':'on'}" aria-pressed="${!ui.batch}">单商品连续完成</button><button data-act="mode" data-v="1" class="${ui.batch?'on':''}" aria-pressed="${ui.batch}">分阶段批量处理</button>`;
  }
  function drawList(){
    const f=document.activeElement?.name,l=shown(),scroll=list.scrollTop;
    list.innerHTML=`${boot?.permissions?.collect?`<form class="row" data-form="find"><input name="url" aria-label="商品链接或分享内容" placeholder="粘贴商品链接，发现商品" style="flex:1" value="${esc(ui.edit.url||'')}"><button>发现</button><label class="link" style="font-size:13px;cursor:pointer">导入1688表格<input class="hide" type="file" accept=".xlsx,.xls" data-file="sheet"></label></form>`:''}
      <form class="row" data-form="search" style="margin-top:8px"><select aria-label="工作视图" data-change="view">${Object.entries(VIEWS).map(([k,v])=>`<option value="${k}" ${k===ui.view?'selected':''}>${v[0]} ${board.items.filter(x=>v[1](x.stage)).length}</option>`).join('')}</select><input name="q" aria-label="搜索商品" placeholder="搜索" value="${esc(ui.q)}" style="flex:1"></form>
      <label style="font-size:13px"><input type="checkbox" data-change="archived" ${ui.archived?'checked':''}> 只看已归档</label>
      ${l.map(x=>`<div class="row" style="flex-wrap:nowrap;gap:4px">${ui.batch?`<input type="checkbox" data-pick="${esc(x.id)}" aria-label="选择 ${esc(x.title)}" ${ui.picked.has(x.id)?'checked':''}>`:''}<button class="lw-item ${x.id===ui.sel&&!ui.batch?'cur':''}" data-s="${x.stage.state}" data-act="open" data-id="${esc(x.id)}">${cover(x)}<span><b>${esc(x.title)}</b><small><span class="st">${esc(x.stage.label)}</span> ${esc(x.itemCode||x.selectionNo||'')}</small></span></button></div>`).join('')||'<p class="mute">这个视图里没有商品。</p>'}`;
    list.scrollTop=scroll;if(f==='q'||f==='url'){const i=list.querySelector(`[name=${f}]`);i?.focus();i?.setSelectionRange(i.value.length,i.value.length);}
    fill(list);
  }

  // ---- single product ----
  const st=(state,text)=>`<span class="st" data-s="${state}">${esc(text)}</span>`;
  const note=(state,text)=>text?`<div class="lw-note" data-s="${state}">${esc(text)}</div>`:'';
  const act=(name,label,cls='',data='',disabled=false)=>`<button data-act="${name}" class="${cls}" ${data} ${disabled?'disabled':''}>${label}</button>`;
  const busyWith=(...kinds)=>detail.commands.some(c=>kinds.includes(c.kind)&&['queued','processing'].includes(c.status));
  const failed=(...kinds)=>{const c=detail.commands.find(c=>kinds.includes(c.kind));return c&&['failed','unknown'].includes(c.status)?note('bad',c.message):'';};
  const skuTable=(e,edit)=>`<div class="lw-x"><table><tr><th>规格</th><th>日文规格名</th><th>发货尺寸</th><th>售价（円）</th></tr>${e.skus.map(k=>`<tr><td>${esc(Object.values(k.attributes).join(' / ')||k.name)}<br><small>${esc(k.name)}</small></td><td>${esc(k.label)||'<span class="mute">未填写</span>'}</td><td>${esc(k.size)}</td><td>${edit?`<input type="number" min="1" step="1" data-price="${esc(k.name)}" aria-label="${esc(k.name)} 售价" value="${ui.edit['p:'+k.name]??(k.price||'')}">`:yen(k.price)}</td></tr>`).join('')}</table></div>`;
  function imageGrid(e,edit){
    const failures=new Map((e.design?.images||[]).filter(i=>/fail/.test(i.state)).map(i=>[i.slot,i]));
    return Object.entries(TYPES).map(([type,label])=>{
      const cards=e.cards.filter(c=>c.type===type);
      return `<h3>${label} <small>${cards.length} 张</small></h3>${cards.length?`<div class="lw-imgs">${cards.map(c=>`<div class="lw-im ${c.review==='需要修改'?'bad':''}"><button class="pic" data-act="view" data-slot="${esc(c.slot)}" aria-label="查看 ${esc(c.filename)}">${picture(ui.sel,c.asset,c.sha256,c.filename)}</button><div>${esc(c.type==='sku'?spec(e,c.sku)||'未关联规格':c.subtype||c.topic||TYPES[type])}</div><small>${esc(c.filename)} · ${c.manual?'人工':'AI'} · ${c.approved?'已确认':esc(c.review)}</small>${c.stale?'<br>'+st('bad','图片与规格名不一致'):''}${edit?`<div class="acts">${act('view','对照与修改','',`data-slot="${esc(c.slot)}"`)}${c.review==='需要修改'?act('review','检查无误','',`data-asset="${esc(c.asset)}" data-v="待审核"`):act('review','需要修改','',`data-asset="${esc(c.asset)}" data-v="需要修改"`)}</div>`:''}</div>`).join('')}</div>`:`<p class="mute">还没有${label}。</p>`}`;
    }).join('')+(failures.size&&edit?`<h3>未完成的图片</h3>${[...failures.values()].map(i=>`<div class="row"><span class="push">${esc(SHOTS[i.shot]||i.shot)} ${esc(i.slot)}：${esc(i.reason||'制作未完成')}</span>${act('remake','重做','',`data-slot="${esc(i.slot)}"`)}</div>`).join('')}`:'');
  }
  const spec=(e,sku)=>{const k=e.skus.find(k=>k.name===sku);return k?[Object.values(k.attributes).join(' / ')||k.name,k.label].filter((v,i,l)=>v&&l.indexOf(v)===i).join(' · '):'';};
  const purposes=(name,value='')=>`<select data-manual="${name}" aria-label="图片用途">${Object.entries(TYPES).map(([k,v])=>`<option value="${k}" ${k===value?'selected':''}>${v}</option>`).join('')}</select>`;
  const skuOptions=(e,name,value='')=>`<select data-manual="${name}" aria-label="对应规格"><option value="">选择规格</option>${e.skus.map(k=>`<option value="${esc(k.name)}" ${k.name===value?'selected':''}>${esc(Object.values(k.attributes).join(' / ')||k.name)}</option>`).join('')}</select>`;
  function manualForm(e){
    const type=ui.edit.type||'main',missing=e.skus.filter(k=>!e.cards.some(c=>c.sku===k.name));
    const folder=ui.files;
    return `<h3>上传人工图片</h3><div class="row">${purposes('type',type)}${type==='sku'?(e.hasVariants?skuOptions(e,'sku',ui.edit.sku):'')+`<input data-manual="label" placeholder="日文规格名，如 ブルー" value="${esc(ui.edit.label??e.skus.find(k=>k.name===ui.edit.sku)?.label??'')}">`:type==='detail'?`<select data-manual="subtype" aria-label="详情用途"><option value="">其他／暂不确定</option>${e.detailTypes.map(t=>`<option ${t===ui.edit.subtype?'selected':''}>${esc(t)}</option>`).join('')}</select>`:''}<label class="go" style="border-radius:8px;cursor:pointer">选择图片<input class="hide" type="file" accept="image/jpeg,image/png,image/webp" data-file="manual" ${type==='sku'||type==='white'?'':'multiple'}></label></div>
      ${type==='sku'&&e.hasVariants&&missing.length?`<p><small>还没有图片的规格：${missing.map(k=>esc(Object.values(k.attributes).join('/')||k.name)).join('、')}</small></p>`:''}${failed('image_upload')}
      <h3>从商品文件夹接收成品</h3><p><small>把成品放进该商品 Google Drive 商品目录里的「成品图」文件夹（可分主图、SKU图、详情图、白底图子文件夹），同步后在这里接收。</small></p>
      ${act('folder',busyWith('folder_list')?'正在读取…':'读取成品文件夹','','',busyWith('folder_list'))}${failed('folder_list','folder_import')}
      ${folder?`<div class="lw-x"><table><tr><th>图片</th><th>用途</th><th>对应规格与日文名</th></tr>${folder.map((f,n)=>`<tr><td><label><input type="checkbox" data-folder="use" data-n="${n}" ${f.use?'checked':''}> ${esc(f.name)}</label><br><small>${f.width}×${f.height}</small></td><td><select data-folder="imageType" data-n="${n}" aria-label="用途">${Object.entries(TYPES).map(([k,v])=>`<option value="${k}" ${k===f.imageType?'selected':''}>${v}</option>`).join('')}</select></td><td>${f.imageType==='sku'?`<div class="row">${e.hasVariants?`<select data-folder="sku" data-n="${n}" aria-label="规格"><option value="">选择规格</option>${e.skus.map(k=>`<option value="${esc(k.name)}" ${k.name===f.sku?'selected':''}>${esc(Object.values(k.attributes).join(' / ')||k.name)}</option>`).join('')}</select>`:''}<input data-folder="label" data-n="${n}" placeholder="日文规格名" value="${esc(f.label||'')}"></div>`:''}</td></tr>`).join('')}</table></div>${act('import','接收所选图片','go')}`:''}`;
  }
  function artPanel(e){
    const d=e.design,running=d&&['等待检查','识别资料','制作中'].includes(d.status)||busyWith('design_start'),done=(d?.images||[]).filter(i=>i.state==='done').length;
    const tabs=`<div class="row" role="group" aria-label="美工方式">${[['ai','AI自动美工'],['man','人工美工'],['mix','AI与人工结合']].map(([k,v])=>act('art',v,ui.art===k?'on':'',`data-v="${k}" aria-pressed="${ui.art===k}"`)).join('')}</div>`;
    const ai=`${d?.materials?`<p><small>已读取原图 ${d.materials.sources} 张、参考图 ${d.materials.references} 张、规格 ${d.materials.skus} 个</small></p>`:''}
      ${running?`<p>${st('sys',d?.status||'正在启动')} ${d?.planned?`已完成 ${done} / ${d.planned} 张`:''}<br>${esc(d?.message||'')}</p><p class="mute">在后台制作，可以先处理其他商品。</p>${d?act('pause','暂停后续制作'):''}`:
      `${d?note(['制作异常','资料读取异常'].includes(d.status)?'bad':'you',[...d.missing,d.message].filter(Boolean).join('\n')):''}${e.designReady.length?note('bad','AI美工暂时不能启动：'+e.designReady.join('；')):''}${!d&&e.materialsAbsent?.length?note('you',e.materialsAbsent.join('；')+'。启动时ERP会检查资料，缺少时会在这里说明。'):''}${failed('design_start')}
      <label class="lw-field"><span>补充说明（可不填）</span><textarea rows="2" data-edit="supplement" placeholder="已确认的颜色、尺寸、使用方法等事实">${esc(ui.edit.supplement??(d?.supplement||(detail.facts?.rows||[]).map(f=>f.label+'：'+f.value).join('\n')))}</textarea></label>
      ${act('design',d?.status==='已暂停'?'继续制作':d?'重新检查并开始':'开始AI美工','go','',!!e.designReady.length)} <small>自动制作白底图、SKU图、主图和详情图，会产生AI制图费用。</small>`}`;
    const manual=running&&ui.art!=='man'?'<p class="mute">AI制作完成后，可以逐张上传替换或补充图片。</p>':manualForm(e);
    return tabs+(ui.art==='man'?manualForm(e):ui.art==='mix'?ai+(d||running?manual:'<p class="mute">先由AI制作整套图片，完成后再上传替换或补充。</p>'):ai);
  }
  function copyPanel(e,edit){
    return Object.entries(COPY).map(([k,[label,max]])=>{const v=ui.edit['c:'+k]??e.copy[k];
      return edit?`<label class="lw-field"><span>${label}${max?`（${[...v].length}/${max}字）`:''}</span>${max?`<input data-edit="c:${k}" maxlength="${max}" lang="ja" value="${esc(v)}">`:`<textarea rows="5" data-edit="c:${k}" lang="ja">${esc(v)}</textarea>`}</label>`:`<h3>${label}</h3><p lang="ja">${esc(v.replace(/<[^>]+>/g,' '))||'<span class="mute">尚未生成</span>'}</p>`;}).join('')
      +(edit?act('copy','保存文案','','',busyWith('save_copy')):'');
  }
  // --- product facts: written once by an employee, shown to shoppers in the description ---
  const FACTS=['サイズ','素材','重量','セット内容','使用方法','注意事項'],MARK='【商品仕様】';
  const factDraft=()=>ui.edit.facts||(ui.edit.facts=(()=>{const saved=detail.facts?.rows||[];return [...FACTS.map(label=>({label,value:saved.find(r=>r.label===label)?.value||''})),...saved.filter(r=>!FACTS.includes(r.label))].map(r=>({...r}));})());
  // ERP keeps only the text and splits it on line breaks, so no markup is offered here.
  const factBlock=rows=>rows.length?[MARK,...rows.map(r=>r.label+'：'+r.value)].join('<br>\n').replace(/<(?!br>\n)/g,'＜').replace(/(?<!<br)>/g,'＞'):'';
  const withFacts=(copy,rows)=>{const base=copy.replace(/(?:\s|<br>)*【商品仕様】[\s\S]*$/,''),block=factBlock(rows);return base+(base&&block?'<br>\n<br>\n':'')+block;};
  const described=e=>!!e?.copy?.pc_description;
  const factsPending=e=>described(e)&&['pc_description','mobile_description'].some(k=>withFacts(e.copy[k],detail.facts?.rows||[])!==e.copy[k]);
  function factsPanel(e){
    const rows=factDraft();
    return `<p><small>按实物或供应商资料填写日文内容，没有依据的留空。保存后会显示在PC端和手机端商品说明里，也会作为AI美工的补充资料。</small></p>
      ${rows.map((f,n)=>`<div class="row lw-fact">${FACTS.includes(f.label)?`<span class="k" lang="ja">${esc(f.label)}</span>`:`<input class="k" data-fact="label" data-n="${n}" lang="ja" aria-label="资料名称" placeholder="名称（日文）" value="${esc(f.label)}">`}<input data-fact="value" data-n="${n}" lang="ja" aria-label="${esc(f.label||'资料内容')}" value="${esc(f.value)}" style="flex:1"></div>`).join('')}
      <div class="row" style="margin-top:8px">${act('addFact','添加一项')}${act('facts',described(e)?'保存并写入商品说明':'保存资料','go','',busyWith('save_copy'))}</div>${failed('save_copy')}${described(e)?'':'<p><small>商品说明生成后，在文案或上架步骤点一次即可写入。</small></p>'}`;
  }
  function attributePanel(e){
    if(!e.attributes.length)return '<p class="mute">商品分类确定后，这里会列出楽天要求的属性。</p>';
    return `<div class="lw-x"><table><tr><th>属性</th><th>内容</th></tr>${e.attributes.map(a=>`<tr><td lang="ja">${esc(a.name)}${a.required?' '+st('you','必填'):''}${a.sku?`<br><small>${esc(spec(e,a.sku)||a.sku)}</small>`:''}</td><td>${a.locked?`${esc(a.value)||'—'} <small>ERP暂不支持填写日期型属性</small>`:a.options?.length?`<select data-edit="a:${esc(a.row)}" aria-label="${esc(a.name)}"><option value="">未填写</option>${a.options.map(o=>`<option ${o===(ui.edit['a:'+a.row]??a.value)?'selected':''}>${esc(o)}</option>`).join('')}</select>`:`<input data-edit="a:${esc(a.row)}" lang="ja" aria-label="${esc(a.name)}" value="${esc(ui.edit['a:'+a.row]??a.value)}">`}${a.unit?` ${esc(a.unit)}`:''}</td></tr>`).join('')}</table></div>${failed('save_attributes')}<p>${act('attributes','保存属性','','',busyWith('save_attributes'))}</p>`;
  }
  const missingAttributes=e=>{const n=e.attributes.filter(a=>a.required&&!a.value).length;return n?` · 必填缺 ${n} 项`:'';};
  const section=(key,title,body)=>`<details class="lw-step" data-keep="${key}" ${ui.edit[key]?'open':''}><summary>${title}</summary>${ui.edit[key]?body():''}</details>`;
  const html=(label,v)=>v?`<h3>${label}</h3><iframe class="lw-html" sandbox title="${label}" srcdoc="${esc(v)}"></iframe>`:'';
  function planView(e){
    const l=e.listing,p=l.plan;
    return `<div class="lw-x"><table><tr><th>店铺</th><td>${esc(l.storeLabel||l.store)}</td></tr><tr><th>楽天标题</th><td lang="ja">${esc(p?.title||e.copy.title)}</td></tr><tr><th>商品分类</th><td>${esc(p?.genreId||e.genre)||'—'}</td></tr>
      <tr><th>分类属性</th><td lang="ja">${e.attributes.filter(a=>a.value).map(a=>esc(a.name+'：'+a.value)).join('、')||'—'}</td></tr>${p?`<tr><th>图片</th><td>${p.images} 张</td></tr><tr><th>首次库存</th><td>每个规格 ${p.quantity}</td></tr>`:''}</table></div>
      ${p?`<h3>销售规格</h3><div class="lw-x"><table><tr><th>系统联携SKU</th><th>规格</th><th>配送方法</th><th>售价</th></tr>${p.variants.map(v=>`<tr><td lang="ja">${esc(v.number)}</td><td lang="ja">${esc(Object.values(v.selectors).join(' / '))||'単品'}</td><td>${esc(v.shipping)}</td><td>${yen(v.price)}</td></tr>`).join('')}</table></div>${html('PC端页面预览',p.pcHtml)}${html('PC端销售说明预览',p.salesHtml)}${html('手机端页面预览',p.mobileHtml)}`:''}`;
  }
  function result(e){
    const l=e.listing;
    return `<p>${st('ok','✓ 楽天上架成功，商品页和库存已回读核实')}</p><p><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url)}</a></p><p><small>${esc(l.storeLabel||l.store)} · ${esc(l.syncedAt)} · 工作已自动完成并记入成果</small></p>${act('next','处理下一个商品','go')}`;
  }
  function action(){
    const {stage,record}=detail,e=detail.state,l=e?.listing;
    if(record.archived)return `<p>已归档，资料与记录保留。</p>${act('restoreRecord','恢复','go')}`;
    if(stage.index===1)return `<p>认领后由你负责这个商品的上市。</p>${act('claim','认领并开始','go')}`;
    if(stage.index===4&&stage.state!=='sys'&&!e)return `${note('bad',detail.record.erpResult?.message)}<p>正式货号 <b>${esc(record.data?.item_code)}</b>。提交后由ERP建立正式商品和全部规格。</p>${act('submit',stage.state==='bad'?'重新提交建档':'提交商品建档','go')}`;
    if(stage.index<=4)return stage.state==='sys'?`<p>${st('sys',stage.label)}</p><p class="mute">完成后自动进入下一步。</p>`:'';
    if(!e?.itemCode)return stage.state==='bad'?note('bad',stage.detail):'<p class="mute">正在读取ERP商品资料。</p>';
    if(stage.index===5)return `${skuTable(e,true)}${failed('save_prices')}<p>${act('prices','确认SKU及售价','go','',busyWith('save_prices'))}</p>`;
    if(stage.index===6)return artPanel(e);
    if(stage.index===7){
      const stale=e.cards.filter(c=>c.stale),marks=e.cards.filter(c=>c.review==='需要修改'),waiting=busyWith('image_revise','image_upload','option_rename','design_remake');
      return `${stage.state==='bad'?note('bad',stage.detail):''}${failed('confirm_images','design_remake','image_revise','option_rename','image_upload','image_review')}${imageGrid(e,true)}<details class="lw-step" style="margin-top:14px" ${ui.edit.add?'open':''} data-keep="add"><summary>补充图片</summary>${manualForm(e)}</details>
        ${section('sf','补充商品资料（尺寸、材质、附件等）',()=>factsPanel(e))}
        ${stale.length?note('bad',`${stale.map(c=>spec(e,c.sku)||c.filename).join('、')}：规格名已经修改，但图片还是旧的。请重新生成、替换图片，或改回规格名。`):''}${marks.length?note('you',`有 ${marks.length} 张标为需要修改。请重新生成、替换，或检查后点「检查无误」。`):''}<p>${act('confirmImages',`确认整套成果（${e.cards.length}张）`,'go','',busyWith('confirm_images')||waiting||!!stale.length||!!marks.length)} <small>确认后自动生成日文资料并预检，不会直接上架。</small></p>`;
    }
    if(stage.index===8)return stage.state==='sys'?`<p>${st('sys',stage.label)}</p><p>${esc(stage.detail)}</p><p class="mute">正在生成日文名称、说明、分类、属性和配送设置，并做上架预检。</p>`:`${note('bad',stage.detail)}${failed('save_copy','recheck','save_prices')}${copyPanel(e,true)}<h3>SKU售价</h3>${skuTable(e,true)}${act('prices','保存售价','','',busyWith('save_prices'))}${section('sf','补充商品资料（尺寸、材质、附件等）',()=>factsPanel(e))}${section('sa',`楽天商品属性${missingAttributes(e)}`,()=>attributePanel(e))}<p>${act('recheck','重新预检','go','',busyWith('recheck'))}</p>`;
    if(stage.index===9||stage.index===10){
      if(stage.state==='sys')return `<p>${st('sys',stage.label)} ${l.uploadTotal?`图片 ${l.uploaded} / ${l.uploadTotal}`:''}</p><p>${esc(stage.detail)}</p><p class="mute">后台上传图片、发布商品、设置库存并回读核实，可以先处理其他商品。</p>`;
      if(l.held)return note('bad',stage.detail||'上次发布结果尚未核实。为避免重复上架，请先在ERP核对原任务。');
      return `${stage.state==='bad'?note('bad',stage.detail):`<p>${st('ok','✓ 上架预检通过')}</p>`}${l.publishAuthorized?note('you','此商品已经授权上架。保存文案、资料或属性后，ERP会从原任务继续上架。'):''}${failed('publish')}${l.autoPublish?'':note('bad','ERP的楽天自动发布当前已暂停，恢复后才能上架。')}<p>${act('publish',`${stage.state==='bad'?'从原任务重试上架到':'一键上架到'} ${esc(l.storeLabel||l.store)}`,'go','',!l.autoPublish||busyWith('publish'))} <small>点击后在楽天公开销售。</small></p>${l.plan?.warnings?.length?note('you',l.plan.warnings.join('\n')):''}${!detail.facts?.rows.length?note('you','还没有补充尺寸、材质、附件等商品资料，顾客在商品页上看不到这些信息。'):factsPending(e)?note('you','补充的商品资料还没有写入商品说明，请在下方保存。'):''}${section('sf','补充商品资料（尺寸、材质、附件等）',()=>factsPanel(e))}${section('sa',`楽天商品属性${missingAttributes(e)}`,()=>attributePanel(e))}${planView(e)}<details class="lw-step" data-keep="copy" ${ui.edit.copy?'open':''}><summary>修改文案</summary>${copyPanel(e,true)}<p><small>修改文案后需重新预检。</small> ${act('recheck','重新预检')}</p></details>`;
    }
    return stage.state==='ok'?result(e):'';
  }
  function past(k){
    const {record}=detail,e=detail.state,p=record.pricing?.results||{};
    if(k===1)return `<p>采购价 ¥${esc(record.data?.custom_单个采购价)}，售价 ${yen(record.data?.custom_实际售价)}，运营后毛利 ${yen(p.custom_运营后毛利润)}（${esc(p.custom_运营后毛利率??'—')}%）</p><p>${esc(record.data?.selectionRationale)}</p>`;
    if(k===2)return `<p>货号 ${esc(record.data?.item_code)}，${esc(e?.itemName)}，${esc(e?.group)}</p>`;
    if(!e?.itemCode)return '<p>已完成</p>';
    if(k===3)return skuTable(e,false);
    if(k===4)return imageGrid(e,false);
    if(k===5)return copyPanel(e,false);
    if(k===6)return planView(e);
    return `<p>选品编号 ${esc(record.selectionNo)}</p>`;
  }
  function drawHead(){
    if(!detail){head.innerHTML=ui.sel?'<p class="mute">正在读取…</p>':'<div class="lw-box"><h2>还没有商品</h2><p>粘贴商品链接即可开始第一个上市工作。</p></div>';return;}
    const {record,stage}=detail,x=current()||{id:record.id,title:record.data?.item_name,cover:null},cur=stage.state==='ok'?8:GROUPS.findIndex(g=>stage.index>=g[1]&&stage.index<=g[2]);
    head.innerHTML=`<div class="lw-box" data-s="${stage.state}"><div class="row" style="flex-wrap:nowrap">${cover(x).replace('lw-th','lw-th big')}<div class="push"><h2>${esc(record.data?.item_name||x.title||'待完善')}</h2><small>${esc([record.data?.item_code,record.selectionNo,record.ownerName].filter(Boolean).join(' · '))}</small><br>${st(stage.state,stage.label)}</div></div>
      <ol class="lw-bar">${GROUPS.map((g,k)=>`<li class="${k<cur?'done':k===cur?'cur':''}" ${k===cur?'aria-current="step"':''}>${k<cur?'✓ ':''}${g[0]}</li>`).join('')}</ol>
      <div class="row" style="margin-top:10px">${Object.entries(AIDS).map(([k,v])=>act('aid',v,ui.aid===k?'on':'',`data-v="${k}" aria-pressed="${ui.aid===k}"`)).join('')}</div></div>`;
    fill(head);
  }
  /** Steps 3–5 are the existing selection workspace itself: same fields, rules and profit engine. */
  async function drawEntry(){
    const s=detail?.stage,want=!ui.batch&&detail&&!detail.record.archived&&s.index>=2&&s.index<=4&&!detail.state?ui.sel:'';
    entry.hidden=!want;
    if(want===entryKey)return;
    entryKey=want;entryDispose?.();entryDispose=null;entry.replaceChildren();
    if(!want)return;
    const {initSelectionWorkspace}=await import('./selection-workspace.js');
    if(entryKey!==want)return;
    await initSelectionWorkspace(entry,'entry',{preserveRoute:true,query:'id='+encodeURIComponent(want),onNavigate:()=>void tick(),onReady:x=>{entryDispose=x.dispose;}});
  }
  // First live run: one product at a time, stated where the employee is about to act.
  function trialNote(){
    const t=detail.trial;if(!t)return '';
    return (t.blocked?note('you',t.blocked):t.current&&t.limited?note('ok','这是当前试运行商品，其他商品暂不能执行上市操作'):'')
      +(t.canSwitch||t.canOpen?`<p class="row">${t.canSwitch?act('trialSwitch','改用这个商品试运行'):''}${t.canOpen?act('trialOpen','试运行正常，全面开放'):''}</p>`:'');
  }
  function drawPanel(){
    if(!detail){panel.innerHTML=panelHtml='';return;}
    const {stage}=detail,cur=stage.state==='ok'?7:GROUPS.findIndex(g=>stage.index>=g[1]&&stage.index<=g[2]),body=action();
    // A new step starts at its own action, not where the previous step was scrolled to.
    if(at!==ui.sel+stage.index+stage.state){at=ui.sel+stage.index+stage.state;ui.force=true;host.ownerDocument.scrollingElement.scrollTop=0;}
    const next=(body?`<section class="lw-box now" data-s="${stage.state}"><h2 style="margin-bottom:8px">${GROUPS[cur][0]}</h2>${trialNote()}${body}</section>`:trialNote())
      +GROUPS.map((g,k)=>k<cur?`<details class="lw-step" data-keep="g${k}" ${ui.edit['g'+k]?'open':''}><summary>✓ ${g[0]}</summary>${ui.edit['g'+k]?past(k):''}</details>`:'').join('')
      +(detail.record.archived||stage.state==='ok'?'':`<details class="lw-step" data-keep="ask" ${ui.edit.ask?'open':''}><summary>请管理者决定</summary>${ui.edit.ask?askForm():''}</details><p>${detail.record.status==='submitted'?'':act('archive','归档此商品','link')}</p>`);
    // Polling must never disturb what the employee is typing or viewing.
    if(next===panelHtml)return;
    const focus=document.activeElement;
    if(panel.contains(focus)&&/^(INPUT|TEXTAREA|SELECT)$/.test(focus.tagName)&&focus.type!=='checkbox'&&focus.type!=='file'&&!ui.force)return;
    panelHtml=next;panel.innerHTML=next;fill(panel);
  }
  const askForm=()=>`<div class="row"><select data-edit="askType" aria-label="决定事项">${DECISIONS.map(d=>`<option ${d===ui.edit.askType?'selected':''}>${d}</option>`).join('')}</select><select data-edit="askTo" aria-label="请谁决定"><option value="">请谁决定</option>${(talk?.people||[]).map(p=>`<option value="${esc(p.id)}" ${p.id===ui.edit.askTo?'selected':''}>${esc(p.displayName||p.name||p.id)}</option>`).join('')}</select><input data-edit="askNote" placeholder="你的建议" value="${esc(ui.edit.askNote)}" style="flex:1">${act('ask','提交')}</div>`;
  function drawAid(){
    aid.hidden=!ui.aid||ui.batch||!detail;grid.classList.toggle('aid',!aid.hidden);if(aid.hidden)return;
    if(aid.contains(document.activeElement)&&document.activeElement.tagName==='INPUT'&&!ui.force)return;
    const {record}=detail,e=detail.state,data=record.data||{},p=record.pricing?.results||{};
    const line=(k,v)=>`<tr><th>${k}</th><td>${v||'—'}</td></tr>`;
    const url=/^https?:/.test(data.sourceUrl||'')?`<a href="${esc(data.sourceUrl)}" target="_blank" rel="noopener">打开采购页面</a>`:'';
    const body={
      info:()=>`<table>${line('选品编号',esc(record.selectionNo))}${line('正式货号',esc(data.item_code))}${line('分类',esc(data.item_group))}${line('品牌',esc(data.brand))}${line('库存类型',esc(data.custom_库存类型))}${line('采购来源',url)}${line('国际物流',esc(data.custom_国际物流方式))}${line('日本发货尺寸',esc(data.custom_日本发货尺寸))}</table><p>${esc(data.custom_商品长标题中文)}</p>`,
      images:()=>e?.cards?.length?`<div class="lw-imgs mini">${e.cards.map(c=>`<div class="lw-im mini"><button class="pic" data-act="view" data-slot="${esc(c.slot)}" aria-label="查看 ${esc(c.filename)}">${picture(ui.sel,c.asset,c.sha256,c.filename)}</button><small>${esc(TYPES[c.type])}</small></div>`).join('')}</div>`:'<p class="mute">还没有图片成果。</p>',
      profit:()=>Object.keys(p).length?`<table>${line('采购价',data.custom_单个采购价?'¥'+esc(data.custom_单个采购价):'')}${line('售价',yen(data.custom_实际售价))}${line('到日本仓成本',yen(p.custom_到日本仓成本))}${line('日本配送',yen(p.custom_日本配送日本))}${line('平台交易成本',yen(p.custom_平台交易成本))}${line('销售运营成本',yen(p.custom_销售运营成本))}${line('运营后毛利润',yen(p.custom_运营后毛利润))}${line('运营后毛利率',p.custom_运营后毛利率==null?'':esc(p.custom_运营后毛利率)+'%')}${line('达标售价',yen(p.custom_目标毛利率达标售价))}</table><p><small>由ERP成本规则计算。</small></p>`:'<p class="mute">完成成本试算后显示。</p>',
      advice:()=>{const l=[...(e?.design?.warnings||[]),...(e?.listing?.plan?.warnings||[])];if(p.custom_目标毛利率达标售价>0&&Number(data.custom_实际售价)<Number(p.custom_目标毛利率达标售价))l.unshift(`当前售价低于目标毛利率达标售价 ${yen(p.custom_目标毛利率达标售价)}`);return l.length?l.map(t=>note('you',t)).join(''):'<p class="mute">目前没有需要注意的建议。</p>';},
      issues:()=>{const l=[...(e?.failures||[]).map(f=>`图片 ${f.slot||''}：${f.message}`),...(e?.design?.missing||[]),e?.handoff?.error,e?.readError,detail.stage.state==='bad'&&e?.listing?.missing].filter(Boolean);return l.length?l.map(t=>note('bad',t)).join(''):'<p class="mute">没有异常。</p>';},
      talk:()=>`${(talk?.messages||[]).slice(-20).map(m=>`<p><b>${esc(talk.people.find(q=>q.id===m.person_id)?.displayName||m.person_id)}</b> <small>${when(m.created_at)}</small><br>${esc(m.body)}</p>`).join('')}<form class="row" data-form="say"><input name="text" aria-label="评论" placeholder="写评论" style="flex:1"><button>发送</button></form><h3>执行记录</h3>${detail.commands.map(c=>`<p>${st({succeeded:'ok',failed:'bad',unknown:'bad'}[c.status]||'sys',c.label)} <small>${when(c.at)} · ${esc(c.actor)}</small>${c.message?'<br>'+esc(c.message):''}</p>`).join('')||'<p class="mute">还没有执行记录。</p>'}`,
    }[ui.aid]();
    aid.innerHTML=`<div class="lw-box"><div class="row"><h2 class="push">${AIDS[ui.aid]}</h2>${act('aid','关闭','link',`data-v="${ui.aid}"`)}</div>${body}</div>`;fill(aid);
  }

  // ---- batch mode: one stage at a time, on real records ----
  const chosen=index=>board.items.filter(x=>ui.picked.has(x.id)&&x.stage.index===index&&x.stage.state==='you');
  function drawBatch(){
    const groups=GROUPS.map(g=>[g[0],board.items.filter(x=>x.stage.state!=='ok'&&x.stage.index>=g[1]&&x.stage.index<=g[2])]);
    const claim=chosen(1),submit=chosen(4),art=chosen(6),images=chosen(7),publish=chosen(9),picked=board.items.filter(x=>ui.picked.has(x.id));
    images.forEach(async x=>{if(batchDetails.has(x.id))return;batchDetails.set(x.id,null);try{batchDetails.set(x.id,await api('/listing-flow/records/'+encodeURIComponent(x.id)));}catch{batchDetails.delete(x.id);}draw();});
    const ready=images.filter(x=>batchDetails.get(x.id)?.state);
    head.innerHTML='';entry.hidden=true;
    const next=`<div class="lw-box"><h2>分阶段批量处理</h2><p class="mute">在左侧勾选商品，或按阶段选择。SKU与定价须逐个确认。</p><div class="row">${groups.map(([n,l],k)=>act('stage',`${n} ${l.length}`,'',`data-v="${k}"`,!l.length)).join('')}${picked.length?act('clear','清除选择','link'):''}</div></div>
      ${picked.length?`<div class="lw-box"><h2>已选 ${picked.length} 个</h2><div class="row" style="margin-top:8px">${claim.length?act('bClaim',`认领 ${claim.length} 个`,'go'):''}${submit.length?act('bSubmit',`提交建档 ${submit.length} 个`,'go'):''}${art.length?act('bArt',`启动AI美工 ${art.length} 个`,'go'):''}${ready.length?act('bImages',`确认下方 ${ready.length} 个商品的成果`,'go'):''}${publish.length?act('bPublish',`一键批量上架 ${publish.length} 个`,'go'):''}${act('bArchive','归档未建档商品','')}</div>${art.length?'<small>AI美工会产生制图费用。</small>':''}${publish.length?'<small>上架后在楽天公开销售，只包含预检已通过的商品。</small>':''}</div>`:''}
      ${ready.map(x=>{const e=batchDetails.get(x.id).state;return `<div class="lw-box"><div class="row"><h2 class="push">${esc(x.title)} <small>${esc(x.itemCode)} · ${e.cards.length}张</small></h2>${act('open','单独处理','',`data-id="${esc(x.id)}"`)}</div><div class="lw-imgs mini" style="margin-top:8px">${e.cards.map(c=>`<div class="lw-im mini"><button class="pic" data-act="zoom" aria-label="放大 ${esc(c.filename)}">${picture(x.id,c.asset,c.sha256,c.filename)}</button></div>`).join('')}</div></div>`;}).join('')}
      <div class="lw-box"><h2>各商品进度</h2><div class="lw-x"><table><tr><th>商品</th><th>步骤</th><th>状态</th><th></th></tr>${(picked.length?picked:shown()).map(x=>`<tr data-s="${x.stage.state}"><td>${esc(x.title)}<br><small>${esc(x.itemCode||x.selectionNo||'')}</small></td><td>${esc(x.stage.step)}</td><td><span class="st">${esc(x.stage.label)}</span></td><td>${act('open','打开','',`data-id="${esc(x.id)}"`)}</td></tr>`).join('')}</table></div></div>`;
    if(next!==panelHtml){panelHtml=next;panel.innerHTML=next;fill(panel);}
  }
  function draw(){
    if(!alive)return;
    drawTop();drawList();
    if(ui.batch){void drawEntry();drawBatch();drawAid();}
    else{drawHead();void guard(drawEntry)();drawPanel();drawAid();}
    ui.force=false;
  }
  const forced=()=>{ui.force=true;panelHtml='';draw();};
  const each=async(l,fn)=>{const errors=[];let done=0;for(const x of l)try{await fn(x);done++;}catch(e){errors.push(x.title+'：'+e.message);}say(`已提交 ${done} 个`+(errors.length?'；未提交：'+errors.join('；'):''),!!errors.length);ui.picked.clear();batchDetails.clear();await load();};
  const version=async id=>(await api('/records/'+encodeURIComponent(id))).version;
  const poolAction=(action,ids,extra={})=>api('/pool/action','POST',{action,ids,...extra});
  const batch=async(action,ids)=>api('/batch','POST',{action,items:await Promise.all(ids.map(async id=>({id,version:await version(id)})))});
  const confirmPayload=e=>({images:e.cards.map(c=>({asset:c.asset,sha256:c.sha256}))});
  const priceRows=e=>e.skus.map(k=>({name:k.name,modified:k.modified,price:Number(ui.edit['p:'+k.name]??k.price)}));
  async function collect(body){
    const r=await api('/pool/collect','POST',{...body,requestKey:crypto.randomUUID()});
    const made=r.items.filter(i=>i.state==='created'),first=made[0]||r.items.find(i=>i.id);
    if(made.length)await poolAction('claim',made.map(i=>i.id)).catch(()=>{});
    ui.edit.url='';ui.view='all';ui.archived=false;
    if(!first)throw Error(r.items.map(i=>i.reason).filter(Boolean).join('；')||'没有可保存的商品');
    say(made.length?`已发现 ${made.length} 个商品`:'这个商品已经在清单里，已为你打开');
    ui.sel=null;await choose(first.id);await load();
  }
  const actions={
    mode:async b=>{ui.batch=!!b.dataset.v;panelHtml='';ui.force=true;await load();},
    open:b=>choose(b.dataset.id),
    aid:async b=>{ui.aid=ui.aid===b.dataset.v?'':b.dataset.v;ui.force=true;if(ui.aid==='talk')await loadTalk();drawHead();drawAid();},
    art:b=>{ui.art=b.dataset.v;forced();},
zoom:b=>{const src=b.querySelector('img')?.src;if(src)openViewer(`<div class="row"><span class="push"></span>${act('closeView','关闭')}</div><img class="lone" alt="" src="${src}">`);},
    view:b=>showCard(b.dataset.slot),
    step:b=>showCard(b.dataset.slot),
    closeView:()=>viewer.close(),
    regenerate:async b=>{
      const c=cardAt(viewSlot),instruction=(ui.edit['i:'+c.asset]||'').trim(),label=renamed(c);
      if(label&&!instruction)throw Error('修改规格名时，请同时写明图片要怎么改');
      if(instruction)await command('image_revise',{items:[{asset:c.asset,instruction,...(label?{label}:{})}]});
      else await command('design_remake',{slot:c.slot});
      settle(c);say('已安排重新生成这一张，其他图片不变');await load();
    },
    rename:async()=>{const c=cardAt(viewSlot),label=renamed(c);if(!label)throw Error('规格名没有修改');await command('option_rename',{asset:c.asset,label});settle(c);say('规格名已提交');await load();},
    trialSwitch:async()=>{await api(`/listing-flow/records/${encodeURIComponent(ui.sel)}/trial`,'POST',{});say('已改为用这个商品试运行');await load();},
    trialOpen:async()=>{await api(`/listing-flow/records/${encodeURIComponent(ui.sel)}/trial`,'POST',{open:true});say('商品上市已全面开放');await load();},
    claim:async()=>{await poolAction('claim',[ui.sel]);await load();},
    submit:async()=>{await batch('submit',[ui.sel]);say('已提交，ERP正在建档');await load();},
    archive:async()=>{if(!confirm('归档后不再出现在日常清单，可随时恢复。确定归档？'))return;await batch('archive',[ui.sel]);say('已归档');ui.sel=null;detail=null;await load();},
    restoreRecord:async()=>{await batch('restore',[ui.sel]);ui.archived=false;await load();},
    design:async()=>{const typed=panel.querySelector('[data-edit=supplement]')?.value.trim();await command('design_start',typed?{supplement:typed}:{});say('AI美工已提交，可以先处理其他商品');await load();},
    pause:async()=>{await command('design_pause');await load();},
addFact:()=>{factDraft().push({label:'',value:''});forced();},
    facts:async()=>{
      const rows=factDraft().map(f=>({label:f.label.trim(),value:f.value.trim()})).filter(f=>f.label&&f.value),e=detail.state;
      if(JSON.stringify(rows)!==JSON.stringify(detail.facts.rows))detail.facts=await api(`/listing-flow/records/${encodeURIComponent(ui.sel)}/facts`,'POST',{rows,version:detail.facts.version});
      delete ui.edit.facts;
      if(!factsPending(e)){say('商品资料已保存');await load();return;}
      await command('save_copy',{modified:e.modified,copy:Object.fromEntries(['pc_description','mobile_description'].map(k=>[k,withFacts(e.copy[k],rows)]))});
      if(detail.stage.index>=8)await command('recheck');
      say('商品资料已写入商品说明，正在重新预检');await load();
    },
    attributes:async()=>{
      const e=detail.state,rows=e.attributes.filter(a=>ui.edit['a:'+a.row]!==undefined&&ui.edit['a:'+a.row]!==a.value).map(a=>({row:a.row,value:ui.edit['a:'+a.row]}));
      if(!rows.length)throw Error('属性没有修改');
      await command('save_attributes',{modified:e.modified,rows});await command('recheck');for(const x of rows)delete ui.edit['a:'+x.row];say('属性已提交，正在重新预检');await load();
    },
    remake:async b=>{await command('design_remake',{slot:b.dataset.slot});say('已提交重做');await load();},
    review:async b=>{await command('image_review',{asset:b.dataset.asset,status:b.dataset.v});await load();},
    restore:async b=>{viewer.close();await command('image_restore',{asset:b.dataset.asset,previous:b.dataset.v});await load();},
    folder:async()=>{ui.files=null;ui.wantFiles=(await command('folder_list')).id;await load();},
    import:async()=>{
      const files=ui.files.filter(f=>f.use).map(({name,sha256,imageType,sku,label})=>({name,sha256,imageType,...(imageType==='sku'?{sku,label}:{})}));
      if(!files.length)throw Error('请勾选要接收的图片');
      if(detail.state.hasVariants&&files.some(f=>f.imageType==='sku'&&!f.sku))throw Error('SKU图需要选择对应规格');
      await command('folder_import',{files});ui.files=null;say('正在接收图片');await load();
    },
    confirmImages:async()=>{await command('confirm_images',confirmPayload(detail.state));say('成果已提交确认');await load();},
    prices:async()=>{await command('save_prices',{modified:detail.state.modified,rows:priceRows(detail.state)});for(const k of Object.keys(ui.edit))if(k.startsWith('p:'))delete ui.edit[k];say('售价已提交ERP');await load();},
    copy:async()=>{
      const copy=Object.fromEntries(Object.keys(COPY).filter(k=>ui.edit['c:'+k]!==undefined&&ui.edit['c:'+k]!==detail.state.copy[k]).map(k=>[k,ui.edit['c:'+k]]));
      if(!Object.keys(copy).length)throw Error('文案没有修改');
      await command('save_copy',{modified:detail.state.modified,copy});say('文案已提交ERP');await load();
    },
    recheck:async()=>{await command('recheck');say('正在重新预检');await load();},
    publish:async()=>{await command('publish',{store:detail.state.listing.store});say('已提交上架，结果会自动回写');await load();},
    next:()=>{const x=board.items.find(i=>i.id!==ui.sel&&['you','bad'].includes(i.stage.state));return x?choose(x.id):say('没有需要处理的商品了');},
    ask:async()=>{
      if(!ui.edit.askTo)throw Error('请选择由谁决定');
      await api('/pool/records/'+encodeURIComponent(ui.sel)+'/interactions/messages','POST',{kind:'comment',requestId:crypto.randomUUID(),recipients:[ui.edit.askTo],body:`请决定：${ui.edit.askType||DECISIONS[0]}（${detail.stage.step}）${ui.edit.askNote?'\n建议：'+ui.edit.askNote:''}`});
      ui.edit.ask=ui.edit.askNote='';say('已通知对方，进度已保存');await loadTalk();forced();
    },
    stage:b=>{const g=GROUPS[b.dataset.v];ui.picked=new Set(board.items.filter(x=>x.stage.state!=='ok'&&x.stage.index>=g[1]&&x.stage.index<=g[2]).map(x=>x.id));draw();},
    clear:()=>{ui.picked.clear();draw();},
    bClaim:()=>each(chosen(1),x=>poolAction('claim',[x.id])),
    bSubmit:()=>each(chosen(4),x=>batch('submit',[x.id])),
    bArt:()=>each(chosen(6),x=>command('design_start',{},null,x.id)),
    bImages:()=>each(chosen(7).filter(x=>batchDetails.get(x.id)?.state),x=>command('confirm_images',confirmPayload(batchDetails.get(x.id).state),null,x.id)),
    bPublish:()=>each(chosen(9),async x=>{const d=await api('/listing-flow/records/'+encodeURIComponent(x.id));if(d.stage.label!==x.stage.label)throw Error('状态已变化，请重新选择');await command('publish',{store:d.state.listing.store},null,x.id);}),
    bArchive:()=>{const l=board.items.filter(x=>ui.picked.has(x.id)&&x.stage.index<4);if(!l.length)return say('所选商品都已建档，不能批量归档',true);if(confirm(`归档 ${l.length} 个未建档商品？可以随时恢复。`))return each(l,x=>batch('archive',[x.id]));},
  };
  const uploads={
    sheet:async([f])=>collect({file:{filename:f.name,base64:await read(f)}}),
    replace:async([f],el)=>{
      const c=detail.state.cards.find(c=>c.asset===el.dataset.asset);if(!c)throw Error('图片已有新版本，请重新打开');
      const label=renamed(c);
      await command('image_upload',{replaces:c.asset,...(label?{label}:{})},await uploadable(f));settle(c);say('图片已提交替换');await load();
    },
    manual:async files=>{
      const imageType=ui.edit.type||'main';
      if(imageType==='sku'&&detail.state.hasVariants&&!ui.edit.sku)throw Error('请先选择这张图对应的规格');
      const label=ui.edit.label??detail.state.skus.find(k=>k.name===ui.edit.sku)?.label;
      for(const f of files)await command('image_upload',{imageType,...(imageType==='sku'?{...(ui.edit.sku?{sku:ui.edit.sku}:{}),...(label?{label}:{})}:{}),...(imageType==='detail'&&ui.edit.subtype?{subtype:ui.edit.subtype}:{})},await uploadable(f));
      delete ui.edit.sku;delete ui.edit.label;say(`已提交 ${files.length} 张图片`);await load();
    },
  };
  const inWorkbench=el=>!entry.contains(el);
  const running=new WeakSet();
  // Saving or confirming inside the embedded selection form moves the flow forward promptly.
  entry.addEventListener('click',ev=>{if(ev.target.closest('button')){clearTimeout(timer);timer=setTimeout(tick,2500);}});
  host.addEventListener('click',guard(async ev=>{
    const b=ev.target.closest('[data-act]');if(!b||!inWorkbench(b)||running.has(b))return;
    running.add(b);const was=b.disabled;b.disabled=true;
    try{await actions[b.dataset.act]?.(b);}finally{running.delete(b);b.disabled=was;}
  }));
  host.addEventListener('submit',guard(async ev=>{
    const f=ev.target.closest('[data-form]');if(!f)return;ev.preventDefault();
    if(f.dataset.form==='find'){const text=f.elements.url.value.trim();if(!text)throw Error('请粘贴商品链接');await collect({text});}
    if(f.dataset.form==='search'){ui.q=f.elements.q.value.trim();await load();}
    if(f.dataset.form==='say'){const text=f.elements.text.value.trim();if(!text)return;await api('/pool/records/'+encodeURIComponent(ui.sel)+'/interactions/messages','POST',{kind:'comment',requestId:crypto.randomUUID(),body:text});await loadTalk();ui.force=true;drawAid();}
  }));
  host.addEventListener('input',ev=>{
    const el=ev.target;if(!inWorkbench(el))return;
    if(el.name==='url')ui.edit.url=el.value;
    if(el.dataset.edit)ui.edit[el.dataset.edit]=el.value;
    if(el.dataset.price)ui.edit['p:'+el.dataset.price]=el.value;
    if(el.dataset.fact)factDraft()[el.dataset.n][el.dataset.fact]=el.value;
    if(el.dataset.manual==='label')ui.edit.label=el.value;
    if(el.dataset.folder==='label')ui.files[el.dataset.n].label=el.value;
  });
  host.addEventListener('change',guard(async ev=>{
    const el=ev.target;if(!inWorkbench(el))return;
    if(el.dataset.change==='against'){ui.against=el.value;showCard(viewSlot);}
    if(el.dataset.change==='view'){ui.view=el.value;draw();}
    if(el.dataset.change==='archived'){ui.archived=el.checked;ui.sel=null;detail=null;await load();}
    if(el.dataset.pick){el.checked?ui.picked.add(el.dataset.pick):ui.picked.delete(el.dataset.pick);draw();}
    if(el.dataset.manual&&el.tagName==='SELECT'){ui.edit[el.dataset.manual]=el.value;if(el.dataset.manual==='sku')delete ui.edit.label;forced();}
    if(el.dataset.folder&&el.dataset.folder!=='label'){const f=ui.files[el.dataset.n];f[el.dataset.folder]=el.type==='checkbox'?el.checked:el.value;if(el.dataset.folder==='sku')f.label=detail.state.skus.find(k=>k.name===el.value)?.label||'';forced();}
    if(el.dataset.file&&el.files.length){const files=[...el.files];el.value='';await uploads[el.dataset.file](files,el);}
  }));
  host.addEventListener('toggle',ev=>{
    const d=ev.target;if(!d.dataset?.keep||ui.edit[d.dataset.keep]===d.open||(!d.open&&!ui.edit[d.dataset.keep]))return;
    ui.edit[d.dataset.keep]=d.open;
    if(d.open&&d.dataset.keep==='ask'&&!talk)void loadTalk().then(forced);else forced();
  },true);
  // A folder listing is read once from its own finished command.
  const takeFiles=()=>{
    const c=ui.wantFiles&&detail?.commands.find(c=>c.id===ui.wantFiles&&c.status==='succeeded');if(!c)return;
    ui.wantFiles=null;const kinds={gallery:'main',white:'white',sku:'sku',detail:'detail'};
    ui.files=(c.files||[]).map(f=>({...f,use:true,imageType:kinds[f.kind]||'detail'}));say(c.message||'已读取');panelHtml='';
  };
  api('/pool/bootstrap').then(b=>{boot=b;drawList();}).catch(()=>{});
  const visible=()=>{if(!document.hidden)void tick();};
  document.addEventListener('visibilitychange',visible);
  void tick();
  return ()=>{alive=false;clearTimeout(timer);entryDispose?.();document.removeEventListener('visibilitychange',visible);host.replaceChildren();};
}
