// One authenticated SSE stream per mounted consumer. No business-data polling.
export function subscribeBusinessSync({url,reconcile,onStatus=()=>{},EventSourceImpl=globalThis.EventSource}){
  let closed=false,dirty=false,running=false,retry,reconnect,source,connected=false,failures=0;
  async function drain(){
    if(closed||running)return;running=true;
    try{while(dirty&&!closed){dirty=false;await reconcile();}if(!closed)onStatus(connected?'connected':'reconnecting');}
    catch(e){if(e.status===401||e.status===403){close();onStatus('unauthorized');}else{dirty=true;onStatus('reconnecting');clearTimeout(retry);retry=setTimeout(drain,500);}}
    finally{running=false;}
  }
  const invalidate=()=>{dirty=true;void drain();};
  function close(){closed=true;clearTimeout(retry);clearTimeout(reconnect);source?.close();}
  function connect(){
    if(closed)return;
    source=new EventSourceImpl(url,{withCredentials:true});
    source.addEventListener('ready',()=>{connected=true;failures=0;invalidate();});
    source.addEventListener('invalidate',invalidate);
    source.addEventListener('auth-required',()=>{close();onStatus('unauthorized');});
    source.onerror=()=>{if(!closed){
      connected=false;onStatus('reconnecting');invalidate();
      // HTTP failures (e.g. old revision's 404 during rollout) permanently close
      // native EventSource. Recreate only CLOSED streams; CONNECTING already
      // has browser-managed retry. Reconciliation still enforces session access.
      if(source.readyState===2){clearTimeout(reconnect);reconnect=setTimeout(connect,Math.min(1000*2**Math.min(failures++,5),30000));}
    }};
  }
  connect();
  return {close};
}
