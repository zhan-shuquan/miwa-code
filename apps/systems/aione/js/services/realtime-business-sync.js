// One authenticated SSE stream per mounted consumer. No business-data polling.
export function subscribeBusinessSync({url,reconcile,onStatus=()=>{},EventSourceImpl=globalThis.EventSource}){
  let closed=false,dirty=false,running=false,retry,source,connected=false;
  async function drain(){
    if(closed||running)return;running=true;
    try{while(dirty&&!closed){dirty=false;await reconcile();}if(!closed)onStatus(connected?'connected':'reconnecting');}
    catch(e){if(e.status===401||e.status===403){close();onStatus('unauthorized');}else{dirty=true;onStatus('reconnecting');clearTimeout(retry);retry=setTimeout(drain,500);}}
    finally{running=false;}
  }
  const invalidate=()=>{dirty=true;void drain();};
  function close(){closed=true;clearTimeout(retry);source?.close();}
  source=new EventSourceImpl(url,{withCredentials:true});
  source.addEventListener('ready',()=>{connected=true;invalidate();});
  source.addEventListener('invalidate',invalidate);
  source.addEventListener('auth-required',()=>{close();onStatus('unauthorized');});
  source.onerror=()=>{if(!closed){connected=false;onStatus('reconnecting');invalidate();}};
  return {close};
}
