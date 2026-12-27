// V1.1 persistence adapter: the existing Work Item / evidence APIs remain authoritative.
// Inject the authenticated aioneApi client; do not send identity or credentials into the prototype.
const path = '/api/v1/work-home';
const workPath = id => path + '/' + encodeURIComponent(id);
const body = (method, data) => ({method, body:JSON.stringify(data)});
export function createWorkHomeV11Service(api) {
  if(typeof api !== 'function') throw new TypeError('Authenticated API client required');
  async function detail(id) {
    const d = await api(workPath(id) + '/execution');
    if(!d?.workItem || d.workItem.id!==id) throw new Error('工作详情返回无效');
    let offset=d.evidenceNextOffset;
    const evidence=[...(d.evidence||[])], visited=new Set();
    while(offset!==null && offset!==undefined) {
      if(!Number.isInteger(offset)||offset<0||visited.has(offset)) throw new Error('工作记录分页异常');
      visited.add(offset);
      const page=await api(workPath(id)+'/evidence?offset='+offset+'&limit=100');
      evidence.push(...page.items); offset=page.nextOffset;
    }
    return {...d,evidence};
  }
  async function list() {
    let offset=0, personId, items=[], visited=new Set();
    do {
      if(!Number.isInteger(offset)||offset<0||visited.has(offset)) throw new Error('工作列表分页异常');
      visited.add(offset);
      const page=await api(path+'?scope=related&limit=100&offset='+offset);
      if(!page.personId|| (personId&&personId!==page.personId)) throw new Error('身份已变化，请重新登录');
      personId=page.personId; items.push(...page.items); offset=page.nextOffset;
    } while(offset!==null&&offset!==undefined);
    return {personId,items};
  }
  // Caller supplies a stable requestId. Replaying an unconfirmed request is safe;
  // never update a stale version automatically, or overwrite another device's edits.
  function versioned(data,version,requestId){
    if(!Number.isInteger(version)||typeof requestId!=='string'||!requestId)throw new Error('缺少保存版本或请求编号');
    return {...data,recordVersion:version,requestId};
  }
  return Object.freeze({
    list, detail,
    download(id,evidenceId){return api(workPath(id)+"/attachments/"+encodeURIComponent(evidenceId));},
    async create({content,homeId,sourceWorkId,requestId}) {
      if(!requestId)throw new Error('缺少创建请求编号');
      return api(path,body('POST',{content,homeId,sourceWorkId,requestId}));
    },
    start(id,version,requestId){return api(workPath(id)+'/start',body('POST',versioned({},version,requestId)));},
    savePlan(id,data,version,requestId){return api(workPath(id)+'/plan',body('PATCH',versioned(data,version,requestId)));},
    saveEvidence(id,data,version,requestId){return api(workPath(id)+'/evidence',body('POST',versioned(data,version,requestId)));},
    complete(id,data,version,requestId){return api(workPath(id)+'/complete',body('POST',versioned(data,version,requestId)));},
  });
}

