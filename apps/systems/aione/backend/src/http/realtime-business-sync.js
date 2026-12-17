import {businessSyncHub} from '../services/realtime-business-sync.js';
// Subscribe first, then ready tells the client to reconcile canonical state.
// No event replay executes business commands or creates duplicate work evidence.
export function realtimeBusinessSync(pool,{authenticate,origin,lifetimeMs=45000,heartbeatMs=10000}){
  const hub=businessSyncHub(pool);
  return async(req,res)=>{
    let stop,heartbeat,lifetime,closed=false,ready=false,dirty=false,running=false;
    const close=()=>{if(closed)return;closed=true;clearInterval(heartbeat);clearTimeout(lifetime);stop?.();res.end();};
    const send=(type,data)=>{if(closed)return; if(!res.write('event: '+type+'\ndata: '+JSON.stringify(data)+'\n\n'))close();};
    const failed=e=>{if(e.status===401||e.status===403)send('auth-required',{});close();};
    const authorize=async()=>{const a=await authenticate(req);if(!['employee','manager'].includes(a.role)||a.purpose==='share')throw Object.assign(Error('无权订阅业务同步'),{status:403});return a;};
    async function flush(){
      if(!ready||running||closed)return;running=true;
      try{while(dirty&&!closed){dirty=false;await authorize();send('invalidate',{topic:'discovery.claim'});}}
      catch(e){failed(e);}finally{running=false;}
    }
    try{
      if(req.get('origin')&&req.get('origin')!==origin)throw Object.assign(Error('请求来源校验失败'),{status:403});
      if(req.get('sec-fetch-site')==='cross-site')throw Object.assign(Error('请求来源校验失败'),{status:403});
      await authorize();
      res.on('close',close);
      stop=await hub.subscribe({event:()=>{dirty=true;void flush();},failed:close});
      if(closed){stop();return;}
      res.set({'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
      res.flushHeaders();res.write('retry: 250\n\n');ready=true;
      send('ready',{topic:'discovery.claim'});void flush();
      heartbeat=setInterval(async()=>{try{await authorize();send('heartbeat',{});}catch(e){failed(e);}},heartbeatMs);
      lifetime=setTimeout(close,lifetimeMs);
    }catch(e){stop?.();if(!res.headersSent)res.status(e.status||503).json({error:e.status?e.message:'实时同步暂不可用'});else close();}
  };
}
