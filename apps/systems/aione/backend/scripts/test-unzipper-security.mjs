import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import JSZip from 'jszip';

const require = createRequire(import.meta.url);
const excelRequire = createRequire(require.resolve('exceljs'));
const unzipper = excelRequire('unzipper');
assert.equal(excelRequire('unzipper/package.json').version, '0.12.5');
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'aione-unzip-security-'));
const timeout = setTimeout(() => { console.error('FAIL ZIP regression timed out'); process.exit(1); }, 15000);
try {
  const zip = new JSZip();
  zip.file('valid.txt', 'complete-entry');
  zip.file('../dest-evil/escaped.txt', 'must-not-write', {createFolders:false});
  zip.file('..\\dest-evil\\windows.txt', 'must-not-write', {createFolders:false});
  const bytes = await zip.generateAsync({type:'nodebuffer'});
  const dest = path.join(root, 'dest');
  await fs.mkdir(dest);
  const extraction = unzipper.Extract({path:dest});
  const completed = extraction.promise();
  Readable.from([bytes]).pipe(extraction);
  await completed;
  assert.equal(await fs.readFile(path.join(dest, 'valid.txt'), 'utf8'), 'complete-entry');
  assert.equal(await fs.stat(path.join(root, 'dest-evil')).then(() => true, () => false), false);
  const opened = await unzipper.Open.buffer(bytes);
  await opened.extract({path:dest});
  assert.equal(await fs.stat(path.join(root, 'dest-evil')).then(() => true, () => false), false);
  await assert.rejects(pipeline(Readable.from([Buffer.from('invalid zip payload')]), unzipper.Parse({forceStream:true})));
  console.log('PASS ZIP sibling-prefix/backslash traversal rejected, valid extraction and malformed input covered');
} finally {
  clearTimeout(timeout);
  // Only this test-created temporary root is removed.
  await fs.rm(root, {recursive:true, force:true});
}
