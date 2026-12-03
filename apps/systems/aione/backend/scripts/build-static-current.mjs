// The production frontend is unbundled static ESM. Build the complete static
// distribution, then verify every literal relative import from the actual shell.
import {cp,mkdir,readFile,stat} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const app=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const root=resolve(app,'../../..'),out=resolve(root,'.local/build-static-current');
await mkdir(out,{recursive:true});
for(const name of ['index.html','js','css','layouts','pages','assets','components','fonts','images']){
  try{await stat(resolve(app,name));}catch{continue;}
  await cp(resolve(app,name),resolve(out,name),{recursive:true});
}
const html=await readFile(resolve(out,'index.html'),'utf8');
const entries=[...html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/g)].map(m=>m[1]).filter(p=>!/^https?:/.test(p));
const seen=new Set();
async function visit(file){
  file=resolve(file.split('?')[0]);if(seen.has(file))return;seen.add(file);
  if(!file.startsWith(out))throw Error('Static import escapes distribution: '+file);
  const text=await readFile(file,'utf8');
  if(!['.js','.mjs'].includes(extname(file)))return;
  execFileSync(process.execPath,['--check',file],{stdio:'pipe',windowsHide:true});
  for(const match of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.[^"']+)["']/g))await visit(resolve(dirname(file),match[1]));
}
for(const entry of entries)await visit(resolve(out,entry));
// The product-home dispatcher uses dynamic page loading; include the V2 route explicitly.
await visit(resolve(out,'js/pages/image-production.js'));
console.log('PASS: complete static distribution and '+seen.size+' shell/route import dependencies: '+out);
