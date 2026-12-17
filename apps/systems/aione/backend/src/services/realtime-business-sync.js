// Transport only. Existing business events remain the sole durable work record.
// PostgreSQL delivers NOTIFY only after the surrounding business transaction commits.
const channel='aione_business_sync';
const hubs=new WeakMap();
export async function publishBusinessSync(client,event){
  await client.query('SELECT pg_notify($1,$2)',[channel,JSON.stringify(event)]);
}
export function businessSyncHub(pool){
  if(hubs.has(pool))return hubs.get(pool);
  let connection,starting;
  const subscribers=new Set();
  function lost(){
    const c=connection;connection=null;
    if(c){c.removeListener('notification',notify);c.removeListener('error',lost);c.removeListener('end',lost);c.release(true);}
    for(const s of [...subscribers])s.failed();
  }
  function notify(message){
    if(message.channel!==channel)return;
    let event;try{event=JSON.parse(message.payload);}catch{return;}
    if(event.topic!=='discovery.claim'||typeof event.id!=='string')return;
    for(const s of subscribers)s.event(event);
  }
  async function start(){
    if(starting)return starting;
    if(connection)return;
    if(!starting)starting=(async()=>{
      const c=await pool.connect();connection=c;
      c.on('notification',notify);c.on('error',lost);c.on('end',lost);
      try{await c.query('LISTEN '+channel);}catch(e){lost();throw e;}
    })().finally(()=>{starting=null;});
    await starting;
  }
  const hub={async subscribe(subscriber){
    subscribers.add(subscriber);
    try{await start();}catch(e){subscribers.delete(subscriber);throw e;}
    return ()=>{subscribers.delete(subscriber);if(!subscribers.size&&connection){const c=connection;connection=null;c.removeListener('notification',notify);c.removeListener('error',lost);c.removeListener('end',lost);c.release(true);}};
  }};
  hubs.set(pool,hub);return hub;
}
