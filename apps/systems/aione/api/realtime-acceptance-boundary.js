// Server-controlled branch boundary. No request/header/query can select production.
export const REALTIME_BRANCH='fix/discovery-realtime-claim';
export const REALTIME_ORIGIN='https://miwa-aione-test-git-fix-discover-80e115-info-64613987s-projects.vercel.app';
export const REALTIME_BACKEND='https://realtime262---aione-acceptance-api-jjlnxogxta-an.a.run.app';
export const REALTIME_AUDIENCE='https://aione-acceptance-api-jjlnxogxta-an.a.run.app';
export function realtimeAcceptanceBoundary(path,env=process.env){
  if(env.VERCEL_ENV!=='preview'||![REALTIME_BRANCH,'fix/discovery-sse-origin'].includes(env.VERCEL_GIT_COMMIT_REF))return null;
  const allowed=/^v1\/auth\/(?:session|logout)$/.test(path)||/^v1\/discovery\/workspace\/(?:mode|me|events|diagnostics|sources(?:\/[A-Za-z0-9_-]+(?:\/command)?)?)$/.test(path);
  return {allowed,backend:REALTIME_BACKEND,audience:REALTIME_AUDIENCE,path:'realtime-acceptance/api/'+path};
}
