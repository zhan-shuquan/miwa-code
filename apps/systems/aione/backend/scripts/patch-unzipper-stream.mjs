// Compatibility patch for the pinned security release. Never patch extraction
// validation: only stop writable finish from prematurely ending readable data.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';

const require = createRequire(import.meta.url);
const excelRequire = createRequire(require.resolve('exceljs'));
const packagePath = excelRequire.resolve('unzipper/package.json');
const version = JSON.parse(fs.readFileSync(packagePath, 'utf8')).version;
if (version !== '0.12.5') throw new Error(`Review unzipper stream patch for version ${version}`);
const file = path.join(path.dirname(packagePath), 'lib/parse.js');
const originalHash = 'e216439288d7133d9081956ec5f4556e4d12753c45c2910a98a3b4ed635950ab';
const original = "  self.on('finish', function() {\n    self.emit('end');\n    self.emit('close');\n  });";
const replacement = '  // AIONE: readable completion follows central-directory parsing and push(null).\n  // Writable finish must not truncate pending entries for ExcelJS consumers.';
const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const unpatched = source.includes(replacement) ? source.replace(replacement, original) : source;
if (createHash('sha256').update(unpatched).digest('hex') !== originalHash) {
  throw new Error('Unrecognized unzipper parser; refuse an unreviewed patch');
}
if (!unpatched.includes(original)) throw new Error('Expected parser completion hook missing');
if (source === unpatched) fs.writeFileSync(file, source.replace(original, replacement));
console.log('PASS pinned unzipper 0.12.5 readable-completion compatibility patch');
