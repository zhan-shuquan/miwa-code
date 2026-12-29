import {createListingFlowCycle} from "./erp-listing-flow-connector.mjs";
import {createErpProductReadCycle} from "./erp-product-read-connector.mjs";
import {processEmployeePermissions} from './employee-permission-writeback.mjs';
// Local ERP agent: outbound HTTPS on the Windows host, local Docker stdin only.
// This leaves the existing ERP network guard and all publishing workers untouched.
import { spawn, execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { connectorTarget, assertContainerTarget } from './erp-connector-target.mjs';
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { executeProductFiles } from './product-file-command.mjs';
import {processEmployeeAuthManagement} from './employee-auth-management.mjs';
import {processCloudStatus} from './product-cloud-status.mjs';
import {recordConnectorEvent} from './connector-observability.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const target = connectorTarget();
const base = target.origin;
const url = new URL(base);
if (
  url.protocol !== "https:" &&
  !["127.0.0.1", "localhost"].includes(url.hostname)
)
  throw Error("HTTPS required");
const token = target.name === 'production'
  ? process.env.AIONE_PRODUCTION_CONNECTOR_TOKEN
  : process.env.AIONE_CONNECTOR_TOKEN;
if (!token) throw Error("Connector token required");
if (target.name === 'production' && token === process.env.AIONE_CONNECTOR_TOKEN)
  throw Error('Production and development connector tokens must be distinct');
const docker = process.env.DOCKER_EXE || "docker";
async function erp(filename, input, timeoutMs = 60000) {
  // Validate before every operation, including after a container recreation.
  assertContainerTarget(target, JSON.parse(execFileSync(docker, ['inspect', target.container], { encoding: 'utf8', windowsHide: true, timeout: 15000 }))[0]);
  if (!target.testReceipts && filename === 'erp-selection-receiver.py')
    throw Error('Test receipt receiver is prohibited in production');
  const source = await readFile(resolve(here, filename));
  return new Promise((resolve, reject) => {
    const child = spawn(
      docker,
      [
        "exec",
        "-i",
        "-e", `MIWA_CONNECTOR_SITE=${target.site}`,
        "-e", `AIONE_EMPLOYEE_PERMISSION_WRITEBACK=${process.env.AIONE_EMPLOYEE_PERMISSION_WRITEBACK==='true'?'true':'false'}`,
        "-w",
        "/home/frappe/frappe-bench",
        target.container,
        "env/bin/python",
        "-c",
        // Compressed: Windows refuses a command line longer than 32,767 characters.
        `import base64,gzip; exec(gzip.decompress(base64.b64decode('${gzipSync(source).toString("base64")}')))`,
      ],
      { windowsHide: true },
    );
    let output = "",
      error = "";
    const timeout = setTimeout(() => {
      child.kill();
      reject(
        Error("ERP bridge timeout; unknown result, receipt remains idempotent"),
      );
    }, timeoutMs);
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (error += d));
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code) return reject(Error(error.slice(-2000)));
      try {
        resolve(JSON.parse(output));
      } catch {
        reject(Error("ERP response invalid"));
      }
    });
    child.stdin.end(input ? JSON.stringify(input) : "");
  });
}
async function api(path, body, binary = false) {
  const r = await fetch(base + "/api/v1/selection-workspace" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      "x-aione-connector-token": token,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) {const error=Error("AIONE " + r.status + ": " + (await r.text()));error.status=r.status;throw error;}
  return binary ? Buffer.from(await r.arrayBuffer()) : r.json();
}
let cloudCheck=null, nextCloudCheck=0;
const audit = event => recordConnectorEvent(process.env.AIONE_CONNECTOR_LOG_DIR,event);
const reportHealth = state => api('/connector/health',{state}).catch(async()=>{
  // Monitoring rollout/availability must not block the existing business channel.
  await audit({type:'monitoring-warning',error:'health_report_unavailable'});
});
async function once() {
  // Personnel revocations must synchronize even when a changed cost rule awaits review.
  const personnel=await api('/connector/employees',await erp('export-erp-employees.py'));
  if(personnel.corrections?.length)await erp('ack-erp-member-corrections.py',personnel.corrections);
  if(process.env.AIONE_EMPLOYEE_AUTH_MANAGEMENT==='true') {
    try {await processEmployeeAuthManagement({base,token,erp});}
    catch {console.warn('Employee account management pending; existing business synchronization continues');}
  }
  if(process.env.AIONE_EMPLOYEE_PERMISSION_WRITEBACK==='true') {
    try {await processEmployeePermissions({api,erp});}
    catch {console.warn('Employee business permission writeback pending; existing synchronization continues');}
  }
  const snapshot = await erp("export-erp-selection-snapshot.py");
  const version = await api("/connector/snapshot", snapshot);
  const directoryReady = await erp("erp-selection-product-files.py", {action:"directory-readiness"});
  const commands = await api("/connector/commands/claim", {directoryReadyPrefixes: directoryReady.status === "succeeded" ? directoryReady.result.prefixes : []});
  for (const command of commands.jobs) {
    let heartbeat;
    let result;
    try {
    if(command.kind==='product_files') heartbeat=setInterval(()=>api('/connector/commands/'+command.id+'/heartbeat',{leaseToken:command.lease_token}).catch(e=>console.error('File lease: '+e.message)),30000);
    result = command.kind === 'product_files' ? await executeProductFiles(command,{erp,api}) : await erp("erp-selection-numbering.py", {
      kind: command.kind,
      payload: command.payload,
    });
    } catch(error) {
      if(command.kind!=='product_files')throw error;
      result={status:'failed',result:{message:error.message,retryable:/EBUSY|EPERM|EACCES|文件被占用|timeout|fetch failed|ECONN|ENET|超时|正在保存商品资料/i.test(error.message)}};
    } finally { if(heartbeat)clearInterval(heartbeat); }
    await api("/connector/commands/" + command.id + "/result", {
      ...result,
      leaseToken: command.lease_token,
    });
    await audit({type:'command-result',id:command.id,kind:command.kind,status:result.status});
  }
  const { jobs } = await api("/connector/claim", { formal: !target.testReceipts });
  for (const job of jobs) {
    let result;
    if (target.testReceipts && job.payload.parameterVersion !== version.version)
      result = {
        status: "conflict",
        result: { message: "ERP参数变化，未覆盖员工确认数据" },
      };
    else {
      const assets = [];
      for (const a of job.payload.assets)
        assets.push({
          ...a,
          base64: (
            await api(
              "/connector/jobs/" + job.id + "/assets/" + a.id,
              undefined,
              true,
            )
          ).toString("base64"),
        });
      result = await erp(target.testReceipts ? "erp-selection-receiver.py" : "erp-selection-product-intake.py", {
        payload: job.payload,
        parameterConflict: job.payload.parameterVersion !== version.version,
        assets,
      });
    }
    await api("/connector/jobs/" + job.id + "/result", {
      ...result,
      leaseToken: job.lease_token,
    });
    console.log(JSON.stringify({ job: job.id, ...result }));
    await audit({type:'job-result',id:job.id,status:result.status});
  }
  console.log("ERP snapshot synchronized; tasks=" + jobs.length);
  // Independent read-only cloud checks must never delay business job processing.
  if(!cloudCheck && Date.now()>=nextCloudCheck){
    nextCloudCheck=Date.now()+60000;
    cloudCheck=processCloudStatus({api,stateRoot:process.env.AIONE_PRODUCT_FILE_STATE})
      .catch(()=>console.warn('Cloud verification receipt pending; business processing unchanged'))
      .finally(()=>{cloudCheck=null;});
    if(process.env.AIONE_CONNECTOR_ONCE==='1')await cloudCheck;
  }
}
// Opt-in independent read lane. No production setting is changed by this branch.
let stopProductRead = false;
if(process.env.AIONE_ERP_PRODUCT_READ_ENABLED === 'true') {
  const cycle=createErpProductReadCycle({erp,api,imageProductionEnabled:process.env.AIONE_IMAGE_PRODUCTION_ENABLED === "true"});
  const readLoop=async()=>{await cycle();if(!stopProductRead)setTimeout(readLoop,10000).unref();};
  void readLoop();
}
// Employee listing actions wait on this lane, so it polls faster than the 60 s business cycle.
if(process.env.AIONE_LISTING_FLOW_ENABLED === 'true') {
  const cycle=createListingFlowCycle({erp,api,audit});
  if(process.env.AIONE_CONNECTOR_ONCE==='1')await cycle();
  else {
    const listingLoop=async()=>{const handled=await cycle();if(!stopProductRead)setTimeout(listingLoop,handled?1000:5000).unref();};
    void listingLoop();
  }
}
let consecutiveFailures=0,lastSuccessAt=null;
do {
  try {
    await audit({type:'cycle',state:'started',lastSuccessAt,consecutiveFailures});
    await reportHealth('started');
    await once();
    await reportHealth('succeeded');
    consecutiveFailures=0;
    lastSuccessAt=new Date().toISOString();
    await audit({type:'cycle',state:'succeeded',lastSuccessAt,consecutiveFailures});
  } catch (e) {
    consecutiveFailures++;
    console.error(String(e.message).split(token).join('[redacted]'));
    await audit({type:'cycle',state:'failed',lastSuccessAt,consecutiveFailures,error:'connector_cycle_failed',message:String(e.message).split(token).join('[redacted]').slice(0,1000)});
    await reportHealth('failed');
    if(process.env.AIONE_CONNECTOR_ONCE === "1") process.exitCode=1;
    // Let the existing scheduled-task restart policy recover a stuck process.
    if(target.name==='production' && consecutiveFailures>=3) {
      process.exitCode=1;
      break;
    }
  }
  if (process.env.AIONE_CONNECTOR_ONCE === "1") break;
  await new Promise((r) =>
    setTimeout(
      r,
      Math.max(10, Number(process.env.AIONE_SYNC_SECONDS) || 60) * 1000,
    ),
  );
} while (true); // eslint-disable-line no-constant-condition -- continuous connector with explicit exit and recovery breaks

stopProductRead = true;
