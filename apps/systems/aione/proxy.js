import {next} from '@vercel/functions';
import {candidateAccess} from './api/work-candidate-access.js';
// Every path, including static assets and direct function URLs. No bypass matcher.
export default function proxy(request) {
  const denied=candidateAccess(request.headers);
  if(denied)return new Response('候选验收访问凭证无效或已到期。',{status:denied.status,headers:{'Cache-Control':'no-store','WWW-Authenticate':'Basic realm="AIONE candidate", charset="UTF-8"'}});
  return next({headers:process.env.AIONE_RELEASE_CANDIDATE_SHA?{'Cache-Control':'private, no-store'}:{}});
}
