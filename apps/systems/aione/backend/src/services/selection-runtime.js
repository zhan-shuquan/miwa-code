import {selectionErpWritesEnabled} from './selection-erp-write-policy.js';
// Release configuration selects an existing service; it never grants permission.
export function selectionRuntime(env = process.env) {
  const mode = env.AIONE_SELECTION_RELEASE_MODE || 'candidate';
  if (mode === 'candidate') return {mode, apiBase:'/api/v1/selection-candidate', isolated:true};
  if (mode !== 'production') throw Error('Unknown selection release mode');
  if (env.AIONE_ACCEPTANCE_ONLY === 'true' || env.AIONE_EMPLOYEE_AUTH_ENABLED !== 'true'
      || env.AIONE_SELECTION_WORKSPACE_ENABLED !== 'true') throw Error('Production selection prerequisites missing');
  return {mode, apiBase:'/api/v1/selection-workspace', isolated:false,
    allowFinalization:env.AIONE_FORMAL_ITEM_INTAKE === '1' && selectionErpWritesEnabled(env)};
}
