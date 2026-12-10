import pool from "../db.js";
import { createSelectionDriveReceiver } from "../src/services/selection-drive-receiver.js";

async function main() {
  const folderId = String(process.env.AIONE_1688_SELECTION_INBOX_FOLDER_ID || "").trim();
  const driveId = String(process.env.AIONE_SHARED_DRIVE_ID || "").trim() || null;
  const target=(await pool.query('SELECT current_database() AS database')).rows[0];
  if(target.database!=='aione')throw Error('Production inbox requires the formal AIONE database');
  if(!folderId)throw Error('AIONE_1688_SELECTION_INBOX_FOLDER_ID is required');
  // Reuse the original pool collector, identity index and attachment store.
  // No migrations, operator fallback, ERP submissions or outbound mutations.
  const receive=createSelectionDriveReceiver({pool});
  const result=await receive({folderId,driveId,
    fileIds:process.env.AIONE_DRIVE_FILE_IDS?.split(',').filter(Boolean)});
  const counts={completed:0,needs_review:0,failed:0};
  for(const item of result.imports)counts[item.status]++;
  process.stdout.write(`${JSON.stringify({ok:!counts.failed,erpWrites:false,scanned:result.scanned,...counts})}\n`);
  if(counts.failed)process.exitCode=1;
}

main()
  .catch((error) => {
    console.error(JSON.stringify({ ok: false, error: error.code || "selection_drive_import_failed", message: error.message, details: error.details || null }, null, 2));
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end().catch(() => {});
  });
