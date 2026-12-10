import assert from 'node:assert/strict';
import express from 'express';
import {randomBytes} from 'node:crypto';
import {createSelectionCandidateConnector} from '../src/http/selection-candidate-connector.js';
let queries=0;
const token=randomBytes(32).toString('hex');
const pool={query:async()=>{queries++;return {rows:[{db:'production',role:'production',schema:'public'}]};}};
assert.throws(()=>createSelectionCandidateConnector(pool,{token:'short'}));
const app=express();app.use(express.json());app.use(createSelectionCandidateConnector(pool,{token}));
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const url='http://127.0.0.1:'+server.address().port;
const call=(path,credential)=>fetch(url+path,{method:'POST',headers:{'content-type':'application/json',...(credential?{'x-aione-connector-token':credential}:{})},body:'{}'});
try{
 assert.equal((await call('/connector/claim')).status,401);
 assert.equal((await call('/connector/claim',randomBytes(32).toString('hex'))).status,401);
 for(const p of ['/connector/snapshot','/connector/employees','/records','/batch'])assert.equal((await call(p,token)).status,403);
 assert.equal(queries,0);
 assert.equal((await call('/connector/claim',token)).status,503);
 assert.equal(queries,1,'Only isolation read allowed; no production queue access');
 console.log('PASS candidate connector: dedicated credential, operation allowlist, production database rejection before queue access');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
