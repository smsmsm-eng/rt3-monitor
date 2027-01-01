const fs=require('fs'),assert=require('assert');
eval(fs.readFileSync('rt3.js','utf8').replace(/boot\(\);\s*$/,'')+`
const sp=Array.from({length:205},(_,i)=>({d:new Date(Date.UTC(2026,11,21+i-199)).toISOString().slice(0,10)}));
const data=sp.map((x,i)=>[x.d,i===199?90:100]);
let h=sp.slice(198).map((x,i)=>({...x,position:[1,0,0,1,0,1,0][i]}));
bindRetreat(h,sp,data);
assert.deepEqual(h.map(x=>x.retreat?.dest),[undefined,'cash','cash',undefined,'bond',undefined,'bond']);
const t=targets({choice:"power",hits:2,count:0},h[1],true);
assert.deepEqual(t,[0,.3,0,0,.7]);
assert.deepEqual(targets({choice:"power",hits:2,count:0},h[4],true),[0,.3,.7,0,0]);
for(const hits of [0,1,2,3]){
 const active=hits>=2;
 assert.deepEqual(targets({choice:"power",hits,count:0},h[0],false),active?[.4,.6,0,0,0]:[1,0,0,0,0]);
 assert.deepEqual(targets({choice:"power",hits,count:0},h[0],true),active?[.2,.3,.5,0,0]:[.5,0,.5,0,0]);
 assert.deepEqual(targets({choice:"power",hits,count:0},h[1],false),active?[0,.6,0,0,.4]:[0,0,0,0,1]);
}
bindRetreat(h,sp,[]);assert.equal(h[1].retreat.dest,'pending');
assert.equal(targets({choice:"power",hits:0,count:0},h[1],true),null);
let old=[{d:'2026-12-18',position:0},{d:'2026-12-21',position:0}];bindRetreat(old,sp,[]);assert.equal(old[1].retreat.dest,'pending');
`);
