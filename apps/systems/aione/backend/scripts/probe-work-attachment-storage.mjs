// Explicit candidate preflight job, run as the real runtime identity. Keeps its
// synthetic canary object as release evidence; never enumerates business files.
import {parseAttachment,saveAttachment,loadAttachment} from '../src/services/work-home-attachment.js';
const sha=process.env.AIONE_RELEASE_COMMIT;
if(!/^[a-f0-9]{40}$/.test(sha||'')||process.env.AIONE_WORK_ATTACHMENT_BUCKET!==(process.env.AIONE_WORK_CANDIDATE==='true'?'miwa-aione-work-candidate-attachments':'miwa-aione-work-attachments'))throw Error('Wrong release storage target');
const bytes=Buffer.from('AIONE private attachment release canary '+sha+'\n','utf8');
const work='release-canary-'+sha,evidence='storage-probe-v1';
const a=parseAttachment({name:'release-canary.txt',mimeType:'text/plain',base64:bytes.toString('base64')});
const saved=await saveAttachment(work,evidence,a);
const read=await loadAttachment(work,evidence,saved);
if(!Buffer.from(read.base64,'base64').equals(bytes))throw Error('Storage canary mismatch');
console.log(JSON.stringify({ok:true,sha,kind:'private-storage-canary',sha256:read.sha256,size:read.size}));
