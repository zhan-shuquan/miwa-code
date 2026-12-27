// Vercel branch previews must never write work data through the production
// bridge. The P0 acceptance server has its own isolated PostgreSQL connection.
export function workHomePreviewBoundary(path,deployment,method='GET'){
  if(deployment!=='preview'||['GET','HEAD','OPTIONS'].includes(String(method).toUpperCase()))return null;
  try{path=decodeURIComponent(path).replace(/\\/g,'/').replace(/\/+/g,'/');}catch{return {status:400,body:{error:'invalid_api_path'}};}
  if(!/^v1\/(?:work-home|work-items|work-evidence|work-sessions|results)(?:\/|$)/i.test(path))return null;
  return {status:409,body:{error:'work_home_isolated_preview_required',message:'此Vercel预览未接入工作之家隔离数据库，禁止写入正式工作数据。请使用本次提供的隔离验收入口。'}};
}
