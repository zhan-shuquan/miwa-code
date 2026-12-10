// @ts-check
import {SESSION_COOKIE} from '../http/employee-auth.js';

// Reuse the canonical session endpoint without copying passwords or granting
// the acceptance runtime access to the production database.
/** @param {import('pg').Pool} pool @param {{request?: typeof fetch}} options */
export function acceptanceSession(pool,{request=fetch}={}){
  return {async session(token){
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
    const response=await request('https://aione.miwa-happyhouse.com/api/v1/auth/session',{
      headers:{cookie:`${SESSION_COOKIE}=${token}`,accept:'application/json'},
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
    });
    if(response.status===401||response.status===403)return null;
    if(!response.ok)throw Error('Canonical session service unavailable');
    const current=await response.json();
    if(current.purpose!=='business'||current.identity?.personId!=='86000'||current.identity?.identitySource!=='canonical_database')return null;
    const snapshot=(await pool.query("SELECT value FROM selection_workspace_config WHERE key='erp-employees'")).rows[0]?.value;
    const matches=snapshot?.employees?.filter(e=>e.memberId===current.identity.personId&&e.status==='Active')||[];
    if(matches.length!==1||!matches[0].employeeId||!matches[0].prefix)throw Error('Reviewed candidate employee mapping required');
    return {purpose:'business',identity:current.identity,employee:{...matches[0],name:current.identity.displayName}};
  }};
}
