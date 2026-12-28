import {timingSafeEqual} from 'node:crypto';
export function candidateAccess(headers,env=process.env,now=Date.now()) {
  if(!env.AIONE_RELEASE_CANDIDATE_SHA&&!env.AIONE_WORK_CANDIDATE&&!env.AIONE_CANDIDATE_ACCESS_TOKEN)return null;
  const secret=env.AIONE_CANDIDATE_ACCESS_TOKEN||'';
  const expiry=Date.parse(env.AIONE_CANDIDATE_ACCESS_EXPIRES||'');
  if(env.AIONE_WORK_CANDIDATE!=='true'||!/^[a-f0-9]{40}$/.test(env.AIONE_RELEASE_CANDIDATE_SHA)||env.AIONE_RELEASE_CANDIDATE_SHA!==env.VERCEL_GIT_COMMIT_SHA||env.VERCEL_ENV!=='production'||secret.length<32||!Number.isFinite(expiry)||expiry<=now)
    return {status:503,error:'candidate_access_unavailable'};
  const supplied=headers.get?headers.get('authorization'):headers.authorization;
  const expected='Basic '+Buffer.from('candidate:'+secret).toString('base64');
  const a=Buffer.from(String(supplied||'')),b=Buffer.from(expected);
  if(a.length!==b.length||!timingSafeEqual(a,b))return {status:401,error:'candidate_access_required'};
  return null;
}
