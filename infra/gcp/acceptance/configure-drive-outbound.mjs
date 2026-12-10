// Run on the dedicated candidate host after folder/scopes approval and readback.
// No IAM changes, user OAuth cache, service account key or production configuration.
import {hostname} from 'node:os';
import {readFile,writeFile,rename,stat} from 'node:fs/promises';
const root='/srv/aione-acceptance';
const folder='1_KGzw0XXkVP0Z2rltxPNSvhOZyWHtZy7';
if(hostname()!=='aione-acceptance'||process.getuid()!==0)throw Error('Dedicated candidate host/root required');
if(process.argv[2]!=='--apply-approved-folder')throw Error('Explicit approved folder action required');
const file=root+'/config/connector.json';
const cfg=JSON.parse(await readFile(file,'utf8'));
if(cfg.environment!=='acceptance'||cfg.nativeERP?.productRoot!==root+'/isolated-product-files'||cfg.nativeERP?.databaseContainer!=='aione-selection-candidate-db')throw Error('Candidate isolation mismatch');
await stat('/srv/aione-acceptance/tools/rclone-v1.76.0/rclone');
const config=root+'/config/rclone-candidate.conf';
await writeFile(config,'[aione-selection-candidate]\ntype = drive\nscope = drive\nenv_auth = true\nroot_folder_id = '+folder+'\n',{mode:0o600});
cfg.cloudSync={scope:'selection-candidate',remote:'aione-selection-candidate:',rootFolderId:folder,localRoot:root+'/isolated-product-files',rcloneExe:'/srv/aione-acceptance/tools/rclone-v1.76.0/rclone',rcloneConfig:config,copyBeforeVerify:true};
await writeFile(file+'.drive-pending',JSON.stringify(cfg,null,2)+'\n',{mode:0o600});
await rename(file+'.drive-pending',file);
console.log('Candidate-only Drive configuration prepared; service restart and real hash verification still required.');
