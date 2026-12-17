import {applyInvitationEmailProof} from './invitation-email-proof.js';
import { hashPassword, verifyPassword, validatePassword, newSessionToken, tokenDigest } from './password-credentials.js';

const denied = () => Object.assign(new Error('账号或密码错误，或暂时无法登录'), {status:401});
const error = (message, status=400) => Object.assign(new Error(message), {status});
export function createEmployeeAuthService(pool,{invitationMemberIds=null,allowActiveEmployees=false}={}) {
  const invitationScope=allowActiveEmployees||invitationMemberIds===null?null:new Set(invitationMemberIds);
  async function transaction(fn) {
    const c = await pool.connect();
    try { await c.query('BEGIN'); const value = await fn(c); await c.query('COMMIT'); return value; }
    catch(e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  async function employee(c, personId) {
    const snapshot = (await c.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0]?.value;
    const found = snapshot?.employees?.filter(e=>e.memberId===personId) || [];
    if(found.length!==1 || found[0].status!=='Active' || found[0].loginEnabled!==true) return null;
    const person=(await c.query("SELECT id,display_name,primary_email,metadata FROM people WHERE id=$1 AND status='active' AND archived_at IS NULL",[personId])).rows[0];
    if(!person)return null;
    const e=await applyInvitationEmailProof(c,{...found[0]},person);
    return {...e,person};
  }
  async function audit(c,personId,actor,action,result) {
    await c.query('INSERT INTO aione_auth_audit(person_id,actor_id,action,result) VALUES($1,$2,$3,$4)',[personId,actor,action,result]);
  }
  async function credential(c,id) {
    await c.query('INSERT INTO aione_auth_credentials(person_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
    return (await c.query('SELECT * FROM aione_auth_credentials WHERE person_id=$1 FOR UPDATE',[id])).rows[0];
  }
  async function revoke(c,id) {
    await c.query('UPDATE aione_auth_credentials SET auth_epoch=auth_epoch+1,google_not_before=now(),updated_at=now() WHERE person_id=$1',[id]);
    await c.query('UPDATE aione_auth_sessions SET revoked_at=now() WHERE person_id=$1 AND revoked_at IS NULL',[id]);
  }
  async function issue(c,e,cred,method,remember,purpose='business') {
    const token=newSessionToken();
    const seconds=purpose==='activate'?600:remember?14*86400:8*3600;
    await c.query(`INSERT INTO aione_auth_sessions(token_hash,person_id,auth_epoch,method,purpose,expires_at)
      VALUES($1,$2,$3,$4,$5,now()+make_interval(secs=>$6))`,[tokenDigest(token),e.memberId,cred.auth_epoch,method,purpose,seconds]);
    await c.query('UPDATE aione_auth_credentials SET last_login_at=now() WHERE person_id=$1',[e.memberId]);
    return {token,seconds,remember:remember===true,purpose,identity:{subjectType:'person',subjectId:e.memberId,personId:e.memberId,displayName:e.name,primaryEmail:e.loginEmail||e.person.primary_email,authSource:method,identitySource:'canonical_database'}};
  }
  // Shared database throttle; attempts are consumed before any expensive hash work.
  async function throttle(account,address) {
    return transaction(async c=>{
      let blocked=false;
      for(const [scope,value,limit] of [['address',address,60],['account',account,8]]) {
        const key=tokenDigest(scope+':'+value);
        const row=(await c.query(`INSERT INTO aione_auth_throttle(key_hash,attempts) VALUES($1,1)
          ON CONFLICT(key_hash) DO UPDATE SET
            attempts=CASE WHEN aione_auth_throttle.window_start<now()-interval '15 minutes' THEN 1 ELSE aione_auth_throttle.attempts+1 END,
            window_start=CASE WHEN aione_auth_throttle.window_start<now()-interval '15 minutes' THEN now() ELSE aione_auth_throttle.window_start END
          RETURNING attempts`,[key])).rows[0];
        blocked ||= row.attempts>limit;
        if(blocked)break;
      }
      return blocked;
    });
  }
  async function login({account,password,remember=false,address='unknown'}) {
    const normalized=typeof account==='string'?account.trim().toLowerCase():'';
    if(normalized.length>254 || await throttle(normalized,address)) throw denied();
    // Exact canonical employee ID or explicitly verified login email only.
    const snap=(await pool.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0]?.value;
    if(normalized.includes('@'))for(const e of snap?.employees||[]) {
      if(!e.loginEmailVerified&&String(e.loginEmail||'').toLowerCase()===normalized) {
        const p=(await pool.query('SELECT metadata FROM people WHERE id=$1',[e.memberId])).rows[0];
        await applyInvitationEmailProof(pool,e,p);
      }
    }
    const matches=(snap?.employees||[]).filter(e=>normalized.includes('@')
      ? e.loginEmailVerified===true && String(e.loginEmail||'').toLowerCase()===normalized
      : String(e.memberId||'').toLowerCase()===normalized);
    const id=matches.length===1?matches[0].memberId:null;
    const current=id?(await pool.query('SELECT password_hash FROM aione_auth_credentials WHERE person_id=$1',[id])).rows[0]:null;
    const valid=await verifyPassword(password,current?.password_hash);
    const result=await transaction(async c=>{
      const e=id?await employee(c,id):null;
      const cred=e?await credential(c,id):null;
      if(!valid || !e || cred.password_hash!==current?.password_hash || (cred.must_change && (!cred.temporary_expires_at || new Date(cred.temporary_expires_at)<=new Date()))) {
        await audit(c,e?.memberId||null,null,'login','denied'); return null;
      }
      const session=await issue(c,e,cred,'password',remember,cred.must_change?'activate':'business');
      await audit(c,id,id,'login','success'); return session;
    });
    if(!result)throw denied();
    return result;
  }
  async function session(token,{allowActivation=false,client=pool}={}) {
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
    const row=(await client.query(`SELECT s.*,c.must_change,c.temporary_expires_at FROM aione_auth_sessions s
      JOIN aione_auth_credentials c ON c.person_id=s.person_id AND c.auth_epoch=s.auth_epoch
      WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()`,[tokenDigest(token)])).rows[0];
    if(!row || (!allowActivation && row.purpose!=='business'))return null;
    if(row.purpose==='activate' && (!row.temporary_expires_at || new Date(row.temporary_expires_at)<=new Date()))return null;
    const e=await employee(client,row.person_id);
    return e?{...row,employee:e,identity:{subjectType:'person',subjectId:e.memberId,personId:e.memberId,displayName:e.name,primaryEmail:e.loginEmail||e.person.primary_email,authSource:row.method,identitySource:'canonical_database'}}:null;
  }
  async function changePassword(token,{currentPassword,newPassword}) {
    validatePassword(newPassword);
    const s=await session(token,{allowActivation:true}); if(!s)throw denied();
    if(await throttle('password-change:'+s.person_id,'password-change:'+s.person_id))throw denied();
    const old=(await pool.query('SELECT password_hash FROM aione_auth_credentials WHERE person_id=$1',[s.person_id])).rows[0];
    if(!await verifyPassword(currentPassword,old?.password_hash))throw denied();
    if(await verifyPassword(newPassword,old.password_hash))throw error('新密码不能与原密码相同');
    const hashed=await hashPassword(newPassword);
    await transaction(async c=>{
      const cred=await credential(c,s.person_id);
      if(String(cred.auth_epoch)!==String(s.auth_epoch)||cred.password_hash!==old.password_hash)throw denied();
      if(!await employee(c,s.person_id))throw denied();
      const live=(await c.query('SELECT 1 FROM aione_auth_sessions WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()',[tokenDigest(token)])).rowCount;
      if(!live)throw denied();
      await c.query('UPDATE aione_auth_credentials SET password_hash=$2,must_change=false,temporary_expires_at=NULL,activated_at=COALESCE(activated_at,now()) WHERE person_id=$1',[s.person_id,hashed]);
      await revoke(c,s.person_id);
      await audit(c,s.person_id,s.person_id,'password-change','success');
    });
    // All sessions, including this one, are revoked; a fresh sign-in is required.
  }
  async function resetPassword({personId,temporaryPassword,actor},client=null) {
    const hashed=await hashPassword(temporaryPassword);
    const apply=async c=>{
      if(!await employee(c,personId))throw error('员工尚未启用登录',409);
      await credential(c,personId);
      await c.query("UPDATE aione_auth_credentials SET password_hash=$2,must_change=true,temporary_expires_at=now()+interval '24 hours' WHERE person_id=$1",[personId,hashed]);
      await revoke(c,personId);
      await audit(c,personId,actor,'password-reset','success');
    };
    await (client?apply(client):transaction(apply));
  }
  async function revokeAll({personId,actor},client=null) {
    const apply=async c=>{await credential(c,personId);await revoke(c,personId);await audit(c,personId,actor,'revoke-sessions','success');};
    await (client?apply(client):transaction(apply));
  }
  // Caller must verify Google's signature/audience/email_verified first.
  // Only an existing immutable subject binding is accepted, never an email match.
  async function googleLogin({subject,issuedAt,remember=false}) {
    return transaction(async c=>{
      const bound=(await c.query("SELECT person_id FROM external_identities WHERE provider='google' AND subject=$1 AND status='active'",[subject])).rows[0];
      const e=bound?await employee(c,bound.person_id):null;
      if(!e)throw denied();
      const cred=await credential(c,e.memberId);
      if(cred.google_not_before && (!Number.isFinite(issuedAt)||issuedAt*1000<new Date(cred.google_not_before).getTime()))throw error('请重新完成Google身份验证',401);
      // A temporary password cannot be bypassed by a different authentication method.
      if(cred.password_hash && cred.must_change)throw error('请使用临时密码完成首次改密后再使用Google登录',403);
      const result=await issue(c,e,cred,'google',remember);
      await audit(c,e.memberId,e.memberId,'google-login','success');
      return result;
    });
  }
  async function logout(token) {await pool.query('UPDATE aione_auth_sessions SET revoked_at=now() WHERE token_hash=$1',[tokenDigest(token)]);}
  async function bindGoogle(sessionToken,{ticket,subject,email}) {
    const current=await session(sessionToken);if(!current)throw denied();
    if(typeof ticket!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(ticket))throw error('绑定凭证无效',403);
    await transaction(async c=>{
      // Consistent with employee sync / legacy identity resolver lock ordering.
      await c.query("SELECT pg_advisory_xact_lock(hashtext('employee-master-cache'))");
      const cred=await credential(c,current.person_id);
      if(String(cred.auth_epoch)!==String(current.auth_epoch)||!await employee(c,current.person_id))throw denied();
      const live=(await c.query('SELECT 1 FROM aione_auth_sessions WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>now()',[tokenDigest(sessionToken)])).rowCount;
      if(!live)throw denied();
      const proof=(await c.query('SELECT * FROM aione_google_binding_tickets WHERE token_hash=$1 AND person_id=$2 AND used_at IS NULL AND expires_at>now() FOR UPDATE',[tokenDigest(ticket),current.person_id])).rows[0];
      if(!proof)throw error('绑定凭证已过期或不属于当前员工',403);
      const previous=(await c.query("SELECT person_id,status FROM external_identities WHERE provider='google' AND subject=$1 FOR UPDATE",[subject])).rows[0];
      if(previous && (previous.person_id!==current.person_id||previous.status!=='active'))throw error('该Google身份已有绑定记录，请管理员核查',409);
      await c.query(`INSERT INTO external_identities(id,provider,subject,person_id,email_snapshot,status,source_system)
        VALUES($1,'google',$2,$3,$4,'active','erp-authorized-binding') ON CONFLICT(provider,subject) DO NOTHING`,['google:'+subject,subject,current.person_id,email]);
      await c.query('UPDATE aione_google_binding_tickets SET used_at=now() WHERE token_hash=$1',[tokenDigest(ticket)]);
      await audit(c,current.person_id,current.person_id,'google-bind','success');
    });
  }
  // First-password invitations reuse the same identity, hashing, credential,
  // revocation, throttle and audit mechanisms as ordinary authentication.
  const invitationDenied=()=>error('邀请无效、已失效或账号暂不允许激活，请联系管理员',403);
  const validToken=t=>typeof t==='string'&&/^[A-Za-z0-9_-]{43}$/.test(t);
  const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
  async function activationEmployee(c,id,{verifiesEmail=false,provision=false}={}) {
    if(invitationScope&&!invitationScope.has(id))throw invitationDenied();
    if(verifiesEmail&&!allowActiveEmployees&&(!invitationScope||!invitationScope.has(id)))throw invitationDenied();
    if(provision)await provisionInviteIdentity(c,id);
    const e=await employee(c,id);
    const rows=(await c.query("SELECT key,value FROM selection_workspace_config WHERE key IN ('erp-employees','pool-grants','connector-health')")).rows;
    const config=Object.fromEntries(rows.map(r=>[r.key,r.value]));
    const snap=config['erp-employees'],health=config['connector-health'];
    const fresh=t=>Number.isFinite(Date.parse(t))&&Date.now()-Date.parse(t)>=-60000&&Date.now()-Date.parse(t)<180000;
    const keys=['research','collect','assign','manage','manageGrants'];
    const identity=(await c.query('SELECT metadata FROM people WHERE id=$1',[id])).rows[0];
    if(!e||(!e.loginEmailVerified&&!verifiesEmail)||!e.loginEmail||!e.employeeId||!e.permissionsManaged
      ||identity?.metadata?.erpEmployeeId!==e.employeeId
      ||snap?.authSchemaVersion!==1||snap?.permissionsSchemaVersion!==1
      ||!fresh(snap.receivedAt)||!fresh(health?.lastSuccessAt)||health?.state==='failed'
      ||keys.some(k=>typeof e.businessPermissions?.[k]!=='boolean'||config['pool-grants']?.[id]?.[k]!==e.businessPermissions[k]))throw invitationDenied();
    if(verifiesEmail)await assertEmailAvailable(c,e);
    return e;
  }
  async function assertEmailAvailable(c,e) {
    const snap=(await c.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0]?.value;
    if((snap?.employees||[]).some(other=>other.memberId!==e.memberId&&normalizeEmail(other.loginEmail)===normalizeEmail(e.loginEmail)))throw error('邮箱已属于其他员工',409);
    const conflicts=await c.query(`SELECT person_id FROM person_login_emails WHERE LOWER(email)=$1 AND person_id<>$2
      UNION SELECT id FROM people WHERE LOWER(primary_email)=$1 AND id<>$2
      UNION SELECT person_id FROM external_identities WHERE LOWER(email_snapshot)=$1 AND person_id<>$2`,[normalizeEmail(e.loginEmail),e.memberId]);
    if(conflicts.rowCount)throw error('邮箱已有其他身份，请管理员核对',409);
  }
  async function provisionInviteIdentity(c,id) {
    const snap=(await c.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0]?.value;
    const matches=(snap?.employees||[]).filter(e=>e.memberId===id);
    const e=matches.length===1?matches[0]:null;
    if(!e||e.status!=='Active'||!e.loginEnabled||!e.employeeId||!e.loginEmail)throw invitationDenied();
    await assertEmailAvailable(c,e);
    const existing=(await c.query('SELECT metadata,status,archived_at FROM people WHERE id=$1',[id])).rows[0];
    if(existing&&(existing.metadata?.erpEmployeeId!==e.employeeId||existing.status!=='active'||existing.archived_at))throw invitationDenied();
    await c.query(`INSERT INTO people(id,display_name,status,source_system,metadata)
      VALUES($1,$2,'active','erp-employee',$3) ON CONFLICT(id) DO UPDATE
      SET metadata=people.metadata||jsonb_build_object('invitationEmailVerification',true)`,
      [id,e.name,{erpEmployeeId:e.employeeId,erpLoginManaged:true,invitationEmailVerification:true}]);
  }
  async function issueActivation({personId,email,actor,requestId,expiresHours=24,verifyEmail=false}) {
    if(typeof personId!=='string'||!personId||personId.length>100||typeof actor!=='string'||!actor||actor.length>254
      ||typeof requestId!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)
      ||typeof verifyEmail!=='boolean'||!Number.isInteger(expiresHours)||expiresHours<1||expiresHours>72)throw error('邀请参数无效');
    return transaction(async c=>{
      await c.query("SELECT pg_advisory_xact_lock(hashtext('employee-master-cache'))");
      const e=await activationEmployee(c,personId,{verifiesEmail:verifyEmail,provision:verifyEmail});
      if(normalizeEmail(email)!==normalizeEmail(e.loginEmail))throw invitationDenied();
      const cred=await credential(c,personId);
      if(cred.password_hash||cred.activated_at||cred.last_login_at)throw error('账号已有凭证，不能使用首次激活邀请重置密码',409);
      const prior=(await c.query('SELECT * FROM aione_activation_invitations WHERE request_id=$1',[requestId])).rows[0];
      if(prior){
        if(prior.person_id!==personId||prior.email!==normalizeEmail(email)||prior.authorized_by!==actor||prior.verifies_email!==verifyEmail)throw error('邀请请求标识冲突',409);
        // Never recover plaintext tokens. Lost delivery is handled by a new
        // request ID, which invalidates the previous invitation atomically.
        return {id:prior.id,alreadyIssued:true,expiresAt:prior.expires_at,used:!!prior.used_at,revoked:!!prior.revoked_at};
      }
      await c.query('UPDATE aione_activation_invitations SET revoked_at=now() WHERE person_id=$1 AND used_at IS NULL AND revoked_at IS NULL',[personId]);
      const token=newSessionToken(),id=newSessionToken();
      const row=(await c.query(`INSERT INTO aione_activation_invitations(id,request_id,person_id,employee_id,email,token_hash,auth_epoch,authorized_by,expires_at,verifies_email)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,now()+make_interval(hours=>$9),$10) RETURNING expires_at`,
        [id,requestId,personId,e.employeeId,normalizeEmail(email),tokenDigest(token),cred.auth_epoch,actor,expiresHours,verifyEmail])).rows[0];
      await audit(c,personId,actor,'activation-invite','issued-or-replaced');
      return {id,token,expiresAt:row.expires_at};
    });
  }
  async function revokeActivation({personId,id,actor}) {
    if(typeof personId!=='string'||typeof id!=='string'||typeof actor!=='string'||!actor)throw error('撤销参数无效');
    return transaction(async c=>{
      await c.query("SELECT pg_advisory_xact_lock(hashtext('employee-master-cache'))");
      const row=(await c.query('SELECT id FROM aione_activation_invitations WHERE id=$1 AND person_id=$2 FOR UPDATE',[id,personId])).rows[0];
      if(!row)throw invitationDenied();
      await c.query('UPDATE aione_activation_invitations SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1 AND used_at IS NULL',[id]);
      await audit(c,personId,actor,'activation-invite','revoked');
      return {ok:true};
    });
  }
  async function activationProof(c,token) {
    if(!validToken(token))throw invitationDenied();
    const proof=(await c.query('SELECT * FROM aione_activation_invitations WHERE token_hash=$1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at>now()',[tokenDigest(token)])).rows[0];
    if(!proof)throw invitationDenied();
    const e=await activationEmployee(c,proof.person_id,{verifiesEmail:proof.verifies_email});
    const cred=(await c.query('SELECT * FROM aione_auth_credentials WHERE person_id=$1',[proof.person_id])).rows[0];
    if(e.employeeId!==proof.employee_id||normalizeEmail(e.loginEmail)!==proof.email||!cred||cred.password_hash||cred.activated_at||String(cred.auth_epoch)!==String(proof.auth_epoch))throw invitationDenied();
    return {proof,e};
  }
  async function activationInfo({token,address='unknown'}) {
    if(await throttle('activation-info:'+tokenDigest(token),'activation:'+address))throw error('请求过于频繁，请稍后重试',429);
    const {proof}=await activationProof(pool,token);
    const [local,domain]=proof.email.split('@');
    return {memberId:proof.person_id,email:proof.email,emailHint:local.slice(0,1)+'***@'+domain,expiresAt:proof.expires_at,verifiesEmail:proof.verifies_email};
  }
  async function activate({token,memberId,email,newPassword,address='unknown'}) {
    if(!validToken(token)||await throttle('activation:'+tokenDigest(token),'activation:'+address))throw invitationDenied();
    try {
      // Reject bad/expired invitations before expensive password work. Recheck
      // under the same lock as employee sync immediately before the write.
      await activationProof(pool,token);
      const hashed=await hashPassword(newPassword);
      return await transaction(async c=>{
        await c.query("SELECT pg_advisory_xact_lock(hashtext('employee-master-cache'))");
        const {proof,e}=await activationProof(c,token);
        if(memberId!==proof.person_id||normalizeEmail(email)!==proof.email)throw invitationDenied();
        const cred=await credential(c,proof.person_id);
        if(cred.password_hash||cred.activated_at||String(cred.auth_epoch)!==String(proof.auth_epoch))throw invitationDenied();
        await c.query('UPDATE aione_auth_credentials SET password_hash=$2,must_change=false,temporary_expires_at=NULL,activated_at=now(),updated_at=now() WHERE person_id=$1',[proof.person_id,hashed]);
        await revoke(c,proof.person_id);
        await c.query('UPDATE aione_activation_invitations SET used_at=now() WHERE id=$1',[proof.id]);
        await audit(c,proof.person_id,proof.person_id,'self-activation','success');
        if(proof.verifies_email) {
          await audit(c,proof.person_id,proof.person_id,'email-verification','invitation-consumed');
          const current=await credential(c,proof.person_id);
          const session=await issue(c,e,current,'password',false);
          await audit(c,proof.person_id,proof.person_id,'login','success');
          return {ok:true,session};
        }
        return {ok:true,message:'密码已设置，请使用员工编号或已核验邮箱登录'};
      });
    } catch(e) {
      await audit(pool,null,null,'self-activation',e.status?'rejected':'unavailable');
      throw e;
    }
  }
  return {principal:id=>employee(pool,id),login,googleLogin,bindGoogle,session,changePassword,resetPassword,revokeAll,logout,issueActivation,revokeActivation,activationInfo,activate};
}
