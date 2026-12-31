const fs=require('fs'),assert=require('assert'),vm=require('vm');
const ctx={};vm.runInNewContext(fs.readFileSync('rt3.js','utf8').replace(/boot\(\);\s*$/,''),ctx);
const {targets,orders7}=ctx;
for(const late of [true,false])for(let hits=0;hits<4;hits++)for(const count of [0,1,4])for(const dest of ['bond','cash','normal']){
 const t=targets({hits,count},{position:dest==='normal'?1:0,retreat:{dest}},late);
 assert(Math.abs(t.reduce((a,b)=>a+b)-1)<1e-9);assert(Math.abs(t[1]-(hits>=2?(late?.3:.6):0))<1e-9);
 if(dest==='cash')assert(t[0]===0&&t[2]===0);
 if(dest==='bond')assert(t[0]===0&&t[3]<1e-8);
 if(dest==='normal')assert(Math.abs(t[0]-(late?.5:1)*(hits>=2?.4:1)*(2/3)**count)<1e-9);
}
let x={lev:40,power:20,bond:40,cash:0,bondCash:0,phase:'late',trade:'normal'},t=[.2,.3,.5,0];
assert(!orders7(x,t,t,{position:1}).reset);
assert(orders7({...x,power:21},t,t,{position:1}).reset);
assert(orders7({...x,phase:'form',lev:80,power:0,bond:0,cash:20},[1,0,0,0],[2/3,0,0,1/3],{position:1}).buy[0]===20);
console.log('75 checks passed')
