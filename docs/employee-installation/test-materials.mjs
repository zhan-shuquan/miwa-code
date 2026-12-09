import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {content,releaseGate} from './content.mjs';
import {fileURLToPath} from 'node:url';
const result=spawnSync(process.execPath,[fileURLToPath(new URL('./generate.mjs',import.meta.url)),'--check-ready'],{encoding:'utf8'});
assert.equal(result.status,2);assert.match(result.stderr,/禁止发送/);
const email=await fs.readFile(new URL('./generated/employee-email.md',import.meta.url),'utf8');
const guide=await fs.readFile(new URL('./generated/installation-guide.md',import.meta.url),'utf8');
const html=await fs.readFile(new URL('./generated/installation-content.fragment.html',import.meta.url),'utf8');
for(const s of content.sections){assert(email.includes(s.title));assert(guide.includes(s.title));assert(html.includes(s.title));for(const t of [...s.paragraphs||[],...s.steps||[]]){assert(email.includes(t));assert(guide.includes(t));}}
for(const key of ['install','phoneAuth','phoneSend','discovery','devices']){assert(email.includes(content.links[key]));assert(guide.includes(content.links[key]));assert(html.includes(content.links[key]));}
assert.equal(releaseGate.ownerApprovedBulkSend,false);
assert(!email.includes('taild44d46'));assert(!email.includes('Bearer'));assert(!html.includes('<script'));
assert(!('pcEdge' in content.links));assert(!content.links.pcChrome&&!content.links.phoneVideo&&!content.links.pcVideo&&!content.links.businessVideo);
assert(email.includes('Unlisted'));assert(email.includes('查看我的商品发现'));assert(email.includes('管理设备授权'));
console.log('PASS: one content source; draft mail/guide/fragment agree; real known links retained; no fake store/video URL; send gate rejects incomplete release.');
