// Display only: preserve original stored identity and full name in tooltips.
export function personDisplayName(value){return String(value??'').replace(/（授权隔离测试）$/u,'').trim();}
