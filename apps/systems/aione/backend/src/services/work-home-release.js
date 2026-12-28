// Server-owned activation. Query strings and browser globals never grant writes.
export const WORK_HOME_SAFETY_VERSION = 'private-work-v1';
export function workHomeRelease(env=process.env) {
  return {isolation:env.AIONE_WORK_CANDIDATE==='true'?'work-candidate-v1':null,enabled:env.AIONE_WORK_HOME_V11_ENABLED==='true',
    attachmentsConfigured:Boolean(env.AIONE_WORK_ATTACHMENT_BUCKET),
    safetyVersion:WORK_HOME_SAFETY_VERSION, releaseCommit:env.AIONE_RELEASE_COMMIT||null, buildCommit:env.AIONE_BUILD_COMMIT||null};
}
export function requireManualWorkEnabled(res) {
  if(workHomeRelease().enabled)return true;
  res.status(503).json({error:'work_home_paused',message:'新工作功能暂未开放，原资料仍可读取；请保留未保存内容，稍后重试。'});
  return false;
}
