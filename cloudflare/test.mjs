import assert from 'node:assert/strict';
import { makeHandler } from './worker.mjs';
const handler=makeHandler({'/index.html':{type:'text/html',body:'private'},'/market.json':{type:'application/json',body:'{}'},'/rt3.js':{type:'text/javascript',body:'private script'}});
const owner={OWNER_EMAIL:'owner@example.test'};
const user=email=>({access:{getIdentity:async()=>({email})}});
const req=(path='/',init={})=>new Request('https://test.invalid'+path,init);
assert.equal((await handler.fetch(req(),{},user('owner@example.test'))).status,503);
for(const path of ['/','/market.json','/rt3.js']){
 assert.equal((await handler.fetch(req(path),owner,{})).status,403);
 assert.equal((await handler.fetch(req(path,{headers:{'Cf-Access-Authenticated-User-Email':'owner@example.test'}}),owner,{})).status,403);
 assert.equal((await handler.fetch(req(path),owner,user('other@example.test'))).status,403);
}
const ok=await handler.fetch(req(),owner,user('OWNER@example.test'));
assert.equal(ok.status,200);assert.equal(await ok.text(),'private');assert.equal(ok.headers.get('Cache-Control'),'private, no-store');
assert.equal((await handler.fetch(req('/market.json'),owner,user('owner@example.test'))).status,200);
assert.equal((await handler.fetch(req('/RULES-v5.md'),owner,user('owner@example.test'))).status,404);
assert.equal((await handler.fetch(req('/',{method:'POST'}),owner,user('owner@example.test'))).status,405);
console.log('Private Worker authorization tests passed');
