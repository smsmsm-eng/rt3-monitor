const fs=require('node:fs'),vm=require('node:vm');const src=fs.readFileSync('rt3.js','utf8').split('function boot()')[0];vm.runInNewContext(src+'\n'+`
const assert=(x,m)=>{if(!x)throw Error(m)};
let s={ds:null,count:0,off:false,vol:false,em:false};for(let i=0;i<9;i++)s=stepState(s,{dev:-6},{dev:0,v:20},4);
assert(s.count===9&&!s.off,'DMA day 9');s=stepState(s,{dev:-1},{dev:0,v:20},3);assert(s.count===10&&!s.off,'FF strict');
s=stepState(s,{dev:-1},{dev:0,v:20},3.01);assert(s.off,'DMA trigger');s=stepState(s,{dev:2.5},{dev:-3,v:31},1);assert(!s.off&&s.vol,'vol independent');s=stepState(s,{dev:2.5},{dev:-3,v:61},1);assert(s.em,'emergency');s=stepState(s,{dev:2.5},{dev:2.5,v:54},1);assert(!s.em&&s.vol,'NDX rebound must not release vol');s=stepState(s,{dev:0},{dev:3,v:25},1);assert(s.vol,'25 held');s=stepState(s,{dev:0},{dev:3,v:24.99},1);assert(!s.vol,'release');
const dates=Array.from({length:250},(_,i)=>new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10));
const data=dates.map((d,i)=>[d,100+i*.1]);const model=calculate({SPX:data,NDX:data,QLD:data,DFF:dates.map(d=>[d,4])});assert(model.h.at(-1).position===1,'calculate aligned');
`);vm.runInNewContext(src+'\n'+`
const assertCSV=(v,m)=>{if(!v)throw Error(m)};
assertCSV(subtractMonths('2031-08-31',6)==='2031-02-28','month-end date');
`);
require('./test-retreat.js');