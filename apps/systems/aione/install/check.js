const status=document.querySelector('#connection');
try {
  const r=await fetch('/api/v1/devices/status',{cache:'no-store',signal:AbortSignal.timeout(10000)});
  const result=await r.json();
  if(!r.ok||result.ready!==true||result.release!=='employee-mobile-v1')throw Error('unavailable');
  status.textContent='安装服务已连接。';document.querySelector('#install').hidden=false;
}catch {status.textContent='安装服务尚未就绪或当前网络暂时无法连接。请联系管理员；不用修改手机设置或反复安装。';}
