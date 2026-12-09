// Reuse existing regression suites against the acceptance server and schema.
import {readFile,writeFile,unlink,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const suites=['test-selection-pool-v2-integration.mjs','test-platform-selection-flow.mjs','test-selection-sku-isolated.mjs','test-selection-files.mjs','test-selection-provenance-api.mjs'];
await mkdir(new URL('../../../../../.local/sku-acceptance/',import.meta.url),{recursive:true});
const results=[];
for(const name of suites){
 let source=await readFile(new URL(name,import.meta.url),'utf8');
 source=source.replaceAll('http://127.0.0.1:8765','http://127.0.0.1:18766').replaceAll('new pg.Pool({connectionString:',"new pg.Pool({options:'-c search_path=test_selection_e2e_20261210',connectionString:");
 if(name==='test-platform-selection-flow.mjs')source=source.replace("import pg from 'pg';","import pg from 'pg';\nimport sharp from 'sharp';").replace(/const png='[^']+';/,"const png=(await sharp({create:{width:8,height:8,channels:3,background:'#'+crypto.randomUUID().replaceAll('-','').slice(0,6)}}).png().toBuffer()).toString('base64');");
 const temporary=new URL('.isolated-'+name,import.meta.url);
 try{await writeFile(temporary,source);const run=spawnSync(process.execPath,[fileURLToPath(temporary)],{encoding:'utf8',env:{...process.env,AIONE_TEST_DB_PORT:'15432'}});results.push({suite:name,status:run.status,output:run.stdout,stderr:run.stderr});if(run.status!==0)throw Error(name+' failed: '+run.stderr);console.log('PASS '+name);}finally{await unlink(temporary).catch(()=>{});}
}
await writeFile('preview-evidence/selection-e2e-regressions.json',JSON.stringify(results,null,2));

