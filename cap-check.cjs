const fs=require('fs'),assert=require('assert'),vm=require('vm');
const ctx={};vm.runInNewContext(fs.readFileSync('rt3.js','utf8').replace(/boot\(\);\s*$/,''),ctx);
const {targets,orders7}=ctx;
for(const late of [true,false])for(let hits=0;hits<4;hits++)for(const count of [0,1,4])for(const dest of ['bond','cash','normal']){
 const t=targets({choice:"power",hits,count},{position:dest==='normal'?1:0,retreat:{dest}},late);
 assert(Math.abs(t.reduce((a,b)=>a+b)-1)<1e-9);assert(Math.abs(t[1]-(hits>=2?(late?.3:.6):0))<1e-9);
 if(dest==='cash')assert(t[0]===0&&t[2]===0);
 if(dest==='bond')assert(t[0]===0&&t[4]<1e-8);
 if(dest==='normal')assert(Math.abs(t[0]-(late?.5:1)*(hits>=2?.4:1)*(2/3)**count)<1e-9);
}
let x={gold:0,lev:40,power:20,bond:40,cash:0,bondCash:0,phase:'late',trade:'normal'},t=[.2,.3,.5,0,0];
assert(!orders7(x,t,t,{position:1}).reset);
assert(orders7({...x,power:21},t,t,{position:1}).reset);
assert(orders7({...x,phase:'form',lev:80,power:0,bond:0,cash:20},[1,0,0,0,0],[2/3,0,0,0,1/3],{position:1}).buy[0]===20);
const {selectSlot}=ctx;
for(const [scores,prior,want] of [
 [[-1,-2],null,'cash'],[[0,-1],null,'power'],[[-1,0],null,'gold'],
 [[2,2],'gold','gold'],[[2,2],null,'power'],[[2,2.000001],null,'gold'],
 [[null,2],null,'pending'],[undefined,'gold','pending'],[[NaN,3],null,'pending']
])assert.equal(selectSlot(scores,prior),want);
for(const choice of ['gold','cash','power'])for(const late of [true,false])for(const dest of ['normal','bond','cash']){
 const a=targets({hits:2,count:0,choice},{position:dest==='normal'?1:0,retreat:{dest}},late);
 assert(Math.abs(a.reduce((s,v)=>s+v,0)-1)<1e-10);
 assert.equal(a[3],choice==='gold'?(late?.3:.6):0);
 assert.equal(a[1],choice==='power'?(late?.3:.6):0);
 assert.equal(a[0],dest==='normal'?(late?.2:.4):0);
}
const gold=[.4,0,0,.6,0],power=[.4,.6,0,0,0],on={position:1};
const hold={...x,phase:'form',power:60,bond:0};
assert.equal(orders7(hold,gold,power,on).sell[1],60);
assert.equal(orders7({...hold,power:0,cash:60},gold,power,on).buy[3],60);
assert(orders7({...x,power:0,gold:21},t,t,on).reset);
assert(!orders7({...x,power:0,gold:20},t,t,on).reset);
assert.deepEqual(Array.from(orders7(hold,[0,0,0,0,1],power,{position:0},true).sell),[40,0,0,0]);
assert.equal(orders7({...hold,power:0,gold:60},[1,0,0,0,0],gold,on).sell[3],60);
console.log('v7 200DMA targets, switches, missing data and cap passed');
