// Dedicated cloud acceptance identity. No service-account key files or production credentials.
export const candidateOrigin='https://aione-acceptance-api-jjlnxogxta-an.a.run.app';
const metadata='http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/';
export function createCandidateTransport({fetchImpl=fetch,now=Date.now}={}) {
  let credential;
  async function identity() {
    if(credential&&credential.until>now())return credential;
    const options={headers:{'Metadata-Flavor':'Google'},redirect:'error',signal:AbortSignal.timeout(10000)};
    const access=await fetchImpl(metadata+'token',options);
    if(!access.ok)throw Error('Candidate workload identity unavailable');
    const accessToken=(await access.json()).access_token;
    if(typeof accessToken!=='string'||!accessToken)throw Error('Invalid workload identity');
    const secret=await fetchImpl('https://secretmanager.googleapis.com/v1/projects/miwa-aione/secrets/aione-selection-candidate-connector-token/versions/latest:access',{
      headers:{Authorization:'Bearer '+accessToken},redirect:'error',signal:AbortSignal.timeout(10000),
    });
    if(!secret.ok)throw Error('Dedicated candidate secret unavailable');
    const token=Buffer.from((await secret.json()).payload?.data||'','base64').toString('utf8').trim();
    if(token.length<32)throw Error('Invalid candidate credential');
    const id=await fetchImpl(metadata+'identity?audience='+encodeURIComponent(candidateOrigin)+'&format=full',options);
    if(!id.ok)throw Error('Candidate audience identity unavailable');
    const idToken=await id.text();
    if(idToken.split('.').length!==3)throw Error('Invalid candidate audience identity');
    credential={token,idToken,until:now()+5*60*1000};return credential;
  }
  return async function api(path,body,binary=false) {
    if(!path.startsWith('/connector/')||/[?#\\\r\n]/.test(path)||path.includes('..'))throw Error('Unexpected candidate operation');
    const auth=await identity();
    const response=await fetchImpl(candidateOrigin+'/api/v1/selection-candidate-connector'+path,{
      method:body?'POST':'GET',redirect:'error',
      headers:{'content-type':'application/json',Authorization:'Bearer '+auth.idToken,'x-aione-connector-token':auth.token},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(60000),
    });
    if(!response.ok){if(response.status===401||response.status===403)credential=undefined;throw Object.assign(Error('Candidate request failed '+response.status),{status:response.status});}
    return binary?Buffer.from(await response.arrayBuffer()):response.json();
  };
}
