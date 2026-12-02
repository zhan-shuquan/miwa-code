import {mkdir,appendFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
export async function recordConnectorEvent(directory,event) {
  if (!directory) return;
  await mkdir(directory,{recursive:true});
  const entry={...event,at:new Date().toISOString(),pid:process.pid};
  await appendFile(join(directory,entry.at.slice(0,10)+'.jsonl'),JSON.stringify(entry)+'\n');
  if (event.type==='cycle') {
    const pending=join(directory,'status.'+process.pid+'.tmp');
    await writeFile(pending,JSON.stringify(entry));
    await rename(pending,join(directory,'status.json'));
  }
}
