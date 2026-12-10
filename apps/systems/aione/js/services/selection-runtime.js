export function validateSelectionRuntime(value) {
  if (value?.mode === 'candidate' && value.apiBase === '/api/v1/selection-candidate' && value.isolated === true)
    return {mode:'candidate',apiBase:value.apiBase,isolated:true,allowFinalization:false};
  if (value?.mode === 'production' && value.apiBase === '/api/v1/selection-workspace' && value.isolated === false
      && typeof value.allowFinalization === 'boolean')
    return {mode:'production',apiBase:value.apiBase,isolated:false,allowFinalization:value.allowFinalization};
  throw Error('选品服务配置无效，未连接业务数据库。');
}
export async function loadSelectionRuntime(request) {
  try { return validateSelectionRuntime(await request('/api/v1/selection-runtime')); }
  catch(error) {
    // Existing deployments without this endpoint retain their current isolated
    // behavior. An outage or denied session must never switch databases.
    if(error.status === 404) return validateSelectionRuntime({mode:'candidate',apiBase:'/api/v1/selection-candidate',isolated:true});
    throw error;
  }
}
