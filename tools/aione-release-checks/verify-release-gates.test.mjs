import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const config=JSON.parse(readFileSync(new URL('apps/systems/aione/vercel.json',root),'utf8'));
const installer=readFileSync(new URL('infra/gcp/automation/INSTALL_CURRENT_AUTOMATION.sh',root),'utf8');
function validate(c,s){
  assert.deepEqual(c.git?.deploymentEnabled,{main:false},'Disable main only; retain other branches’ default Preview behavior');
  assert(!s.includes('--no-require-approval'),'Installer must never remove the approval gate');
  for(const verb of ['create','update']){
    const command=s.match(new RegExp('gcloud builds triggers '+verb+' github[^]*?(?=\\n(?:else|fi))'))?.[0];
    assert(command,`Missing ${verb} trigger path`);
    assert.match(command,/--require-approval(?:\s|$)/,`${verb} must require approval`);
  }
  assert.match(s,/approvalConfig/,'Installer readback must include persisted approval config');
}
test('actual release configuration gates main without executing deployment scripts',()=>{
  validate(config,installer);
  for(const name of ['vercel.ts','vercel.toml'])assert(!existsSync(new URL('apps/systems/aione/'+name,root)),`Review competing ${name} before relying on vercel.json`);
});
test('reject main auto deployment regression',()=>assert.throws(()=>validate({...config,git:{deploymentEnabled:{main:true}}},installer)));
test('reject disabling all Preview branches',()=>assert.throws(()=>validate({...config,git:{deploymentEnabled:false}},installer)));
test('reject approval removed from update path',()=>assert.throws(()=>validate(config,installer.replace('--require-approval','--no-require-approval'))));
test('reject approval missing from create path',()=>assert.throws(()=>validate(config,installer.replace(/--require-approval\n/,'\n'))));
