// Only an explicitly staged production deployment of this exact commit may use
// its private 0%-traffic backend tag. No caller-controlled host or URL is used.
export function workHomeReleaseTarget(env) {
  const sha=env.AIONE_RELEASE_CANDIDATE_SHA;
  if(!sha)return null;
  if(env.VERCEL_ENV!=='production'||!/^[a-f0-9]{40}$/.test(sha)||sha!==env.VERCEL_GIT_COMMIT_SHA)
    throw new Error('work_home_release_pair_mismatch');
  const audience='https://aione-work-candidate-jjlnxogxta-an.a.run.app';
  return {sha,audience,url:`https://candidate-${sha.slice(0,12)}---aione-work-candidate-jjlnxogxta-an.a.run.app`};
}
