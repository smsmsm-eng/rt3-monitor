const fs=require('fs'),assert=require('assert');
eval(fs.readFileSync('rt3.js','utf8').replace(/boot\(\);\s*$/,'')+`
const sp=Array.from({length:205},(_,i)=>({d:new Date(Date.UTC(2026,11,21+i-199)).toISOString().slice(0,10)}));
const data=sp.map((x,i)=>[x.d,i===199?90:100]);
let h=sp.slice(198).map((x,i)=>({...x,position:[1,0,0,1,0,1,0][i]}));
bindRetreat(h,sp,data);
assert.deepEqual(h.map(x=>x.retreat?.dest),[undefined,'cash','cash',undefined,'bond',undefined,'bond']);
const x={phase:'form',age:32,net:100,lev:30,bond:50,cash:20,bondCash:15,profit:0,trade:'normal',legacyOK:true};
let r=dailyPlan(x,h[1],{},0);assert.equal(r.project.aBond,0);assert.equal(r.project.aLev,0);
let a=dailyPlan({...x,lev:0,trade:'retreated'},h[4],{},0);assert.equal(a.project.aBond,65);
bindRetreat(h,sp,[]);assert.equal(h[1].retreat.dest,'pending');
r=dailyPlan(x,h[1],{},0);assert.equal(r.project.aBond,50);assert.equal(r.project.aLev,0);
let old=[{d:'2026-12-18',position:0},{d:'2026-12-21',position:0}];bindRetreat(old,sp,[]);assert.equal(old[1].retreat.dest,'pending');
`);

