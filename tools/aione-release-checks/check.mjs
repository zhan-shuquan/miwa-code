import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../..');
const files=JSON.parse(fs.readFileSync(path.join(here,'files.json'),'utf8'));
for(const file of files){
  const target=path.resolve(root,file);
  if(!target.startsWith(root+path.sep))throw Error('File outside repository');
  const result=spawnSync(process.execPath,['--check',target],{stdio:'inherit'});
  if(result.status!==0)process.exit(result.status||1);
}
const lint=spawnSync(process.execPath,[path.join(here,'node_modules/eslint/bin/eslint.js'),'--config',path.join(here,'eslint.config.mjs'),...files.map(file=>path.resolve(root,file))],{cwd:root,stdio:'inherit'});
if(lint.status!==0)process.exit(lint.status||1);
console.log('PASS syntax and ESLint: '+files.length+' release files');
