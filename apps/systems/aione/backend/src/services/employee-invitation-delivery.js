import {createEmployeeAuthService} from '../auth/employee-auth-service.js';
const fail=(message,status=400)=>Object.assign(Error(message),{status});
const publicReceipt=r=>({requestId:r.request_id,memberId:r.person_id,email:r.email,state:r.state,updatedAt:r.updated_at});
export function createEmployeeInvitationDelivery(pool,{memberIds=[],allowActiveEmployees=false,mailer,auth=createEmployeeAuthService(pool,{invitationMemberIds:memberIds,allowActiveEmployees})}) {
  const scope=new Set(memberIds);
  async function employees(){return (await pool.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0]?.value?.employees||[];}
  async function list(){
    const rows=(await pool.query(`SELECT DISTINCT ON (person_id) * FROM aione_invitation_deliveries ORDER BY person_id,created_at DESC`)).rows;
    const visible=(await employees()).filter(e=>allowActiveEmployees?e.status==='Active'&&e.memberId:scope.has(e.memberId));
    const credentials=(await pool.query('SELECT person_id,password_hash IS NOT NULL AS password_set,activated_at,last_login_at FROM aione_auth_credentials WHERE person_id=ANY($1::text[])',[visible.map(e=>e.memberId)])).rows;
    return {mailReady:mailer.ready,employees:visible.map(e=>{
      const c=credentials.find(c=>c.person_id===e.memberId),d=rows.find(r=>r.person_id===e.memberId);
      return {memberId:e.memberId,name:e.name,email:e.loginEmail||'',loginEnabled:e.loginEnabled,status:e.status,accountOpened:!!(c?.password_set||c?.activated_at||c?.last_login_at),passwordSet:!!c?.password_set,activatedAt:c?.activated_at,lastLoginAt:c?.last_login_at,delivery:d?publicReceipt(d):null};
    })};
  }
  async function send({memberId,requestId,resend=false},actor){
    if(!allowActiveEmployees&&!scope.has(memberId))throw fail('该员工尚未开放邀请',403);
    if(!/^[a-f0-9-]{36}$/.test(requestId||'')||typeof resend!=='boolean')throw fail('邀请请求无效');
    const c=await pool.connect();let locked=false;
    try{
      locked=(await c.query('SELECT pg_try_advisory_lock(hashtext($1)) AS locked',['invitation-mail:'+memberId])).rows[0].locked;
      if(!locked)throw fail('正在发送该员工邀请，请稍后刷新',409);
      const prior=(await c.query('SELECT * FROM aione_invitation_deliveries WHERE request_id=$1',[requestId])).rows[0];
      if(prior){if(prior.person_id!==memberId||prior.actor_id!==actor)throw fail('邀请请求标识冲突',409);return publicReceipt(prior);}
      if(!mailer.ready)throw fail('自动发信尚未配置，请联系平台管理员',503);
      const matches=(await employees()).filter(e=>e.memberId===memberId),e=matches.length===1?matches[0]:null;
      if(!e||e.status!=='Active'||!e.loginEnabled||!e.loginEmail)throw fail('请先在ERP确认员工在职、登录邮箱及开通登录');
      const latest=(await c.query('SELECT * FROM aione_invitation_deliveries WHERE person_id=$1 ORDER BY created_at DESC LIMIT 1',[memberId])).rows[0];
      if(latest&&!resend)throw fail('已有发送记录，请刷新后使用重发邀请',409);
      if(latest&&Date.now()-new Date(latest.created_at).getTime()<60000)throw fail('请等待一分钟再重发，避免重复邮件',429);
      await c.query("INSERT INTO aione_invitation_deliveries(request_id,person_id,actor_id,email,state) VALUES($1,$2,$3,$4,'preparing')",[requestId,memberId,actor,e.loginEmail]);
      let invitation,mailStarted=false;
      try{
        invitation=await auth.issueActivation({personId:memberId,email:e.loginEmail,actor,requestId:'mail-'+requestId,expiresHours:24,verifyEmail:true});
        if(!invitation.token)throw fail('邀请已生成但发送结果待核实，请刷新查看',409);
        await c.query("UPDATE aione_invitation_deliveries SET invitation_id=$2,state='sending',updated_at=now() WHERE request_id=$1",[requestId,invitation.id]);
        mailStarted=true;
        const result=await mailer.send({name:e.name,memberId,email:e.loginEmail,token:invitation.token,expiresAt:invitation.expiresAt});
        const row=(await c.query("UPDATE aione_invitation_deliveries SET state='sent',provider_message_id=$2,updated_at=now() WHERE request_id=$1 RETURNING *",[requestId,result.id])).rows[0];
        return {...publicReceipt(row),expiresAt:invitation.expiresAt};
      }catch(error){
        // Keep an uncertain delivery's link valid. Explicit resend replaces it through existing auth service.
        await c.query('UPDATE aione_invitation_deliveries SET state=$2,updated_at=now() WHERE request_id=$1',[requestId,mailStarted&&!error.definitive?'unknown':'failed']);
        if(!mailStarted&&error.status)throw error;
        throw fail(mailStarted?'发送未确认，请刷新查看记录；不要连续点击。':'邀请未生成，请核对员工状态后重试',503);
      }
    }finally{if(locked)await c.query('SELECT pg_advisory_unlock(hashtext($1))',['invitation-mail:'+memberId]);c.release();}
  }
  return {list,send};
}
