import {randomBytes,randomUUID} from 'node:crypto';
import {tokenDigest} from './password-credentials.js';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const secret=()=>randomBytes(32).toString('base64url');
const roleOf=e=>e.memberType==='external'?'external':e.businessPermissions?.manage===true?'manager':'employee';
export function createDeviceAuthorization(pool,auth,{origin}) {
  if(new URL(origin).protocol!=='https:' && !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Trusted origin required');
  async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(hashtext('discovery-write'))");const result=await fn(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
  async function live(personId,epoch){const principal=await auth.principal(personId);const cred=(await pool.query('SELECT auth_epoch,must_change FROM aione_auth_credentials WHERE person_id=$1',[personId])).rows[0];if(!principal||!cred||cred.must_change||String(cred.auth_epoch)!==String(epoch))fail('账号授权已失效，请重新登录',401);return principal;}
  async function session(token,client){const s=await auth.session(token,{client});if(!s)fail('请使用本人账号登录',401);return s;}
  async function start({kind,label},address){
    if(!['iphone','pc'].includes(kind)||typeof label!=='string'||!label.trim()||label.length>80)fail('设备信息无效');
    // Shared database throttle; no passwords or access tokens in this key.
    const n=(await pool.query(`INSERT INTO aione_auth_throttle(key_hash,attempts) VALUES($1,1) ON CONFLICT(key_hash) DO UPDATE SET attempts=CASE WHEN aione_auth_throttle.window_start<now()-interval '10 minutes' THEN 1 ELSE aione_auth_throttle.attempts+1 END,window_start=CASE WHEN aione_auth_throttle.window_start<now()-interval '10 minutes' THEN now() ELSE aione_auth_throttle.window_start END RETURNING attempts`,[tokenDigest('device-start:'+address)])).rows[0].attempts;
    if(n>20)fail('授权请求过多，请稍后重试',429);
    const device=secret(),user=secret();
    await pool.query("DELETE FROM aione_device_pairings WHERE expires_at<now()-interval '1 day'");
    await pool.query("INSERT INTO aione_device_pairings(device_hash,user_hash,kind,label,expires_at) VALUES($1,$2,$3,$4,now()+interval '10 minutes')",[tokenDigest(device),tokenDigest(user),kind,label.trim()]);
    return {device_code:device,verification_uri:origin+'/device-authorization.html#'+user,expires_in:600,interval:5};
  }
  async function info(user,token){await session(token);const r=(await pool.query('SELECT kind,label,expires_at,person_id FROM aione_device_pairings WHERE user_hash=$1 AND expires_at>now() AND consumed_at IS NULL',[tokenDigest(user)])).rows[0];if(!r)fail('授权请求已失效',410);return {kind:r.kind,label:r.label,expiresAt:r.expires_at,approved:!!r.person_id};}
  async function approve(user,token){return tx(async c=>{const s=await session(token);const r=await c.query('UPDATE aione_device_pairings SET person_id=$2,auth_epoch=$3 WHERE user_hash=$1 AND person_id IS NULL AND consumed_at IS NULL AND expires_at>now() RETURNING kind',[tokenDigest(user),s.person_id,s.auth_epoch]);if(!r.rowCount)fail('请求已授权或已失效',409);await c.query("INSERT INTO aione_auth_audit(person_id,actor_id,action,result) VALUES($1,$1,'device-authorize','approved')",[s.person_id]);return {ok:true};});}
  async function exchange(device){
    if(typeof device!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(device))fail('设备请求无效',401);
    return tx(async c=>{
      const r=(await c.query('SELECT * FROM aione_device_pairings WHERE device_hash=$1 FOR UPDATE',[tokenDigest(device)])).rows[0];
      if(!r||r.consumed_at||new Date(r.expires_at)<=new Date())fail('授权请求已失效',410);
      if(r.last_poll&&Date.now()-new Date(r.last_poll)<5000)return {error:'slow_down',interval:5};
      await c.query('UPDATE aione_device_pairings SET last_poll=now() WHERE device_hash=$1',[tokenDigest(device)]);
      if(!r.person_id)return {error:'authorization_pending',interval:5};
      const e=await live(r.person_id,r.auth_epoch),token='dv_'+secret(),id=randomUUID(),expires=new Date(Date.now()+30*86400000).toISOString();
      await c.query('INSERT INTO aione_device_grants(id,person_id,token_hash,auth_epoch,kind,label,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,r.person_id,tokenDigest(token),r.auth_epoch,r.kind,r.label,expires]);
      await c.query('INSERT INTO discovery_credentials VALUES($1,$2,$3,$4,$5,$6,0,NULL)',[tokenDigest(token),r.person_id,e.name,roleOf(e),'share',expires]);
      await c.query('UPDATE aione_device_pairings SET consumed_at=now() WHERE device_hash=$1',[tokenDigest(device)]);
      await c.query("INSERT INTO aione_auth_audit(person_id,actor_id,action,result) VALUES($1,$1,'device-token','issued')",[r.person_id]);
      return {access_token:token,token_type:'Bearer',expires_in:30*86400,device_id:id};
    });
  }
  async function authenticate(token){
    const r=(await pool.query('SELECT * FROM aione_device_grants WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()',[tokenDigest(token)])).rows[0];if(!r)fail('设备授权已失效，请重新授权',401);
    const e=await live(r.person_id,r.auth_epoch);
    return {personId:r.person_id,name:e.name,role:roleOf(e),purpose:'share',credential:r.token_hash,revalidate:()=>authenticate(token)};
  }
  async function browser(token,{receipt=true}={}){
    // This internal receipt must never be usable as a legacy Bearer credential.
    const s=await session(token),e=s.employee,hash=tokenDigest('canonical:'+token);
    if(receipt)await pool.query('INSERT INTO discovery_credentials VALUES($1,$2,$3,$4,$5,$6,0,NULL) ON CONFLICT(hash) DO UPDATE SET display_name=EXCLUDED.display_name,role=EXCLUDED.role',[hash,s.person_id,e.name,roleOf(e),'session',new Date(s.expires_at).toISOString()]);
    return {personId:s.person_id,name:e.name,role:roleOf(e),purpose:'session',credential:hash,canonical:true,revalidate:client=>session(token,client)};
  }
  async function list(token){const s=await session(token);return (await pool.query('SELECT id,kind,label,created_at,expires_at,revoked_at FROM aione_device_grants WHERE person_id=$1 ORDER BY created_at DESC',[s.person_id])).rows;}
  async function revoke(id,token){return tx(async c=>{const s=await session(token);const r=(await c.query('UPDATE aione_device_grants SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1 AND person_id=$2 RETURNING token_hash',[id,s.person_id])).rows[0];if(!r)fail('设备不存在或不属于本人',404);await c.query('UPDATE discovery_credentials SET revoked=1 WHERE hash=$1',[r.token_hash]);await c.query("INSERT INTO aione_auth_audit(person_id,actor_id,action,result) VALUES($1,$1,'device-revoke','revoked')",[s.person_id]);return {ok:true};});}
  return {start,info,approve,exchange,authenticate,browser,list,revoke};
}
