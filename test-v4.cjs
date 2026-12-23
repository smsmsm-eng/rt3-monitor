const fs=require('node:fs'),vm=require('node:vm');const src=fs.readFileSync('rt3.js','utf8').split('// v5 browser monitor')[0];vm.runInNewContext(src+'\n'+"\nconst assert=(x,m)=>{if(!x)throw Error(m)};\nlet s={ds:null,count:0,off:false,vol:false,em:false};for(let i=0;i<9;i++)s=stepState(s,{dev:-6},{dev:0,v:20},4);\nassert(s.count===9&&!s.off,'DMA day 9');s=stepState(s,{dev:-1},{dev:0,v:20},3);assert(s.count===10&&!s.off,'FF strict');\ns=stepState(s,{dev:-1},{dev:0,v:20},3.01);assert(s.off,'DMA trigger');s=stepState(s,{dev:2.5},{dev:-3,v:31},1);assert(!s.off&&s.vol,'vol independent');s=stepState(s,{dev:2.5},{dev:-3,v:61},1);assert(s.em,'emergency');s=stepState(s,{dev:2.5},{dev:2.5,v:54},1);assert(!s.em&&!s.vol,'release');\nconst a={aLev:0,aSP:0,aBond:0,aCash:100,aRetCash:0,aWait:0,aReserve:0,aNisaCash:0,aUnassigned:0,aCostL:0,aCostB:0,aFirst:'yes',aEntry:0,aProduct:'late',aGain:'yes',aMonthly:'?',phase:'form',heldLev:'1',heldBond:'none',aAge:32,aNetTotal:100};\nconst n={position:1},o={position:0,retreat:{dest:'bond'}},q={dev:0,trigger:false};let p=amountPlan(a,n,q).project;assert(p.aLev===30&&p.aBond===70,'initial');\np=amountPlan({...a,aFirst:'no',aLev:30,aCash:0,aBond:70,heldBond:'bond'},n,q).project;assert(p.aLev===30&&p.aBond===70,'no rebalance');\np=amountPlan({...a,aFirst:'no',aLev:30,aCostL:30,aCash:0,aBond:70,heldBond:'bond'},o,q).project;assert(p.aLev===0&&p.aCash===30,'exit');\np=amountPlan({...a,aFirst:'no',heldLev:'0',aCash:90,aWait:10},n,q).project;assert(p.aLev===90&&p.aWait===10,'recovery protects profit');\np=amountPlan({...a,aFirst:'no',aLev:100,aCostL:100,aCash:0,phase:'late',aMonthly:'yes'},n,q).project;assert(Math.abs(p.aLev-50)<1e-7,'trim');\np=amountPlan({...a,aFirst:'no',aLev:100,aCostL:50,aCash:0},n,{dev:11,trigger:true}).project;assert(p.aLev===50&&p.aWait>44&&p.aWait<45,'profit tax');\np=amountPlan({...a,aFirst:'no',aLev:40,aCostL:30,aCash:0,aBond:40,aWait:20,phase:'late',aMonthly:'done',heldBond:'bond'},n,{dev:-4}).project;assert(p.aLev===50&&p.aWait===10,'dip cap');\nassert(!amountPlan({...a,aSP:10},n,q).project,'legacy SP block');assert(!amountPlan({...a,aBond:10,heldBond:'?'},n,q).project,'legacy bond block');assert(!amountPlan({...a,heldLev:'pending'},n,q).project,'pending block');\nlet m=monthlyAmounts({...a,aFirst:'no',aCash:0,aLev:50,aBond:50,heldBond:'bond',phase:'late',aMonthly:'done'},n,10);assert(m.lev===5&&m.bond===5,'monthly target');\nm=monthlyAmounts({...a,aFirst:'no',aCash:0,heldLev:'0'},o,10);assert(m.lev===0&&m.bond===0&&m.cash===10,'retreat monthly');\nconst dates=Array.from({length:250},(_,i)=>new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10));\nconst data=dates.map((d,i)=>[d,100+i*.1]);const model=calculate({SPX:data,NDX:data,QLD:data,DFF:dates.map(d=>[d,4])});assert(model.h.at(-1).position===1,'calculate aligned');\n");vm.runInNewContext(src+'\n'+"\nconst assertCSV=(v,m)=>{if(!v)throw Error(m)};\nconst parsed=parsePlanCSV('\\uFEFFmonth,income,tsumitate,growth\\r\\n2027-02,20,10,0\\r\\n2027-01,30,10,20\\n');\nassertCSV(parsed.length===2&&parsed[0][0]==='2027-01'&&parsed[0][1]===30,'CSV BOM/CRLF/sort');\nassertCSV(validateRows([]).length===0,'empty saved plan');\nlet rejected=false;try{parsePlanCSV('2027-01,1,,2')}catch{rejected=true}assertCSV(rejected,'empty CSV cell');\nrejected=false;try{parsePlanCSV('2027-01,1,1,2\\n2027-01,1,1,2')}catch{rejected=true}assertCSV(rejected,'duplicate month');\nassertCSV(subtractMonths('2031-08-31',6)==='2031-02-28','month-end date');\n");console.log('RT3 simplified A v5 checks passed, including CSV/migration helpers');

vm.runInNewContext(src+'\n'+"\nconst check=(ok,msg)=>{if(!ok)throw Error(msg)};\nconst a={aLev:0,aSP:0,aBond:70,aCash:0,aRetCash:20,aWait:10,aReserve:0,aNisaCash:0,aUnassigned:0,aCostL:0,aCostB:70,aFirst:'no',aEntry:0,aProduct:'late',aGain:'no',aMonthly:'?',phase:'form',heldLev:'0',heldBond:'bond',aAge:32,aNetTotal:100};\nconst off={position:0,retreat:{dest:'bond'}},normal={position:1},q={dev:0,trigger:false};\nlet r=amountPlan(a,off,q);check(r.project.aRetCash===20&&r.project.aBond===70,'retreat cash preserved');\nr=amountPlan({...a,aCash:10},off,q);check(r.project.aRetCash===20&&r.project.aBond===80&&r.project.aCash===0,'sale proceeds only buy bonds');\nr=amountPlan(a,normal,q);check(r.project.aRetCash===20&&r.project.aLev===0&&r.project.aBond===0&&r.project.aCash===70&&r.project.aWait===10,'cash accounted first; sell only ETF shortfall before same-day fund order');\nr=amountPlan({...a,aRetCash:0,aLev:20,heldLev:'recovering'},normal,q);check(r.project.aLev===20&&r.project.aCash===70&&r.project.aBond===0,'sell only shortfall');\nr=amountPlan({...a,aRetCash:0,aLev:20,aCash:70,aBond:0,heldLev:'recovering'},normal,q);check(r.project.aLev===90&&r.project.aWait===10,'complete recovery');\nr=amountPlan({...a,aRetCash:0,aLev:20,aCostL:20,heldLev:'recovering'},off,q);check(r.project.aLev===0&&r.project.aCash===20,'new retreat during recovery');\nr=amountPlan({...a,phase:'late',aMonthly:'done',aBond:10,aCostB:10,aRetCash:90,aWait:0},normal,q);check(r.project.aLev===50&&r.project.aBond===50&&r.project.aRetCash===0,'late recovery surplus');\nlet m=monthlyAmounts(a,off,25);check(m.cash===25&&m.bond===0&&m.lev===0,'monthly cash only');\nm=monthlyAmounts({...a,aRetCash:0,aLev:50,aBond:50,aWait:0,heldLev:'1',phase:'late',aMonthly:'done'},normal,10);check(m.lev===5&&m.bond===5&&m.cash===0,'normal contribution unchanged');\ncheck(monthlyAmounts({...a,heldLev:'recovering'},normal,25)===null,'no monthly trade during incomplete recovery');\n");console.log('v5 r1 retreat cash tests passed');

vm.runInNewContext(src+'\n'+`
const ok=(v,m)=>{if(!v)throw Error(m)};
const x={lev:0,bond:0,cash:100,profit:0,bondCash:100,trade:'first',legacyOK:true,phase:'form',trim:'?',gain:'?',costL:null,costB:null,age:32,net:100};
const on={position:1},off={position:0,retreat:{dest:'bond'}},q={trigger:false,dev:0};
let r=dailyPlan(x,on,q);ok(r.project.aLev===30&&r.project.aBond===70,'compact initial');
r=dailyPlan({...x,bondCash:80},off,q);ok(r.project.aBond===80&&r.project.aRetCash===20,'compact initial retreat');
r=dailyPlan({...x,trade:'normal',lev:70,bond:30,cash:10,bondCash:0},on,q);ok(r.project.aLev===80&&r.project.aBond===30,'compact normal new money');
r=dailyPlan({...x,trade:'normal',phase:'late',trim:'done',lev:60,bond:40,cash:10,bondCash:0},on,q);ok(r.project.aLev===60&&r.project.aBond===50,'compact preservation contribution');
r=dailyPlan({...x,trade:'normal',phase:'late',trim:'done',lev:80,costL:80,bond:20,cash:10,bondCash:0},on,q);ok(r.project.aLev===55&&r.project.aCash===25&&r.project.aUnassigned===10,'cap before contribution');
r=dailyPlan({...x,trade:'retreated',bond:70,cash:30,profit:10,bondCash:0},off,q);ok(r.project.aBond===70&&r.project.aRetCash===20&&r.project.aWait===10,'compact retreat');
r=dailyPlan({...x,trade:'retreated',bond:70,cash:30,profit:10,bondCash:0},on,q);ok(r.project.aLev===0&&r.project.aBond===0&&r.project.aCash===70&&r.project.aRetCash===20&&r.project.aWait===10,'compact recovery sale stage');
r=dailyPlan({...x,trade:'normal',lev:100,bond:0,cash:10,bondCash:0,costL:50,gain:'yes'},on,{trigger:true,dev:11});ok(r.project.aLev===50&&r.project.aUnassigned===10,'compact profit before contribution');
r=dailyPlan({...x,cash:100,profit:30,bondCash:80},on,q);ok(!r.project,'invalid cash split');
r=dailyPlan({...x,legacyOK:false},on,q);ok(!r.project,'migration block');
r=dailyPlan({...x,trade:'pending'},on,q);ok(!r.project,'pending block');
const m=migrateDaily({values:{aLev:'0',aBond:'0',aSP:'0',aCash:'10',aRetCash:'20',aWait:'30',aUnassigned:'40',aNisaCash:'560',aReserve:'500',aFirst:'no',heldLev:'0',phase:'form'}});
ok(m.cash==='100'&&m.profit==='30'&&m.bondCash==='10'&&!m.legacyOK&&m.trade==='retreated','migration excludes reserves and requires confirmation');
`);console.log('Compact daily UI adapter tests passed');

vm.runInNewContext(src+'\n'+`
const check=(v,m)=>{if(!v)throw Error(m)};
const x={lev:0,bond:0,cash:100,profit:0,bondCash:100,trade:'first',phase:'form',legacyOK:true,trim:'?',gain:'?',costL:null,costB:null};
let a=allocationTarget(x,{position:1});check(a.lev===30&&a.bond===70&&a.cash===0,'initial target');
a=allocationTarget({...x,trade:'normal',lev:40,bond:40,cash:20,bondCash:0,profit:10},{position:1});check(a.lev===90&&a.bond===0&&a.cash===10,'protect profit in formation target');
a=allocationTarget({...x,trade:'normal',phase:'late',lev:40,bond:40,cash:20,bondCash:0,profit:10},{position:1});check(a.lev===50&&a.bond===40&&a.cash===10,'late target');
a=allocationTarget({...x,trade:'retreated',lev:0,bond:70,cash:30,bondCash:5,profit:10},{position:0,retreat:{dest:'bond'}});check(a.lev===0&&a.bond===75&&a.cash===25,'retreat cash preserved in target');
a=allocationTarget({...x,trade:'normal',lev:70,bond:0,cash:30,bondCash:5,profit:10},{position:0,retreat:{dest:'bond'}});check(a.lev===0&&a.bond===75&&a.cash===25,'retreat target sale proceeds to bonds');
check(!allocationTarget({...x,cash:5,bondCash:6},{position:0,retreat:{dest:'bond'}}),'invalid split');
check(!allocationTarget(x,{position:null}),'unknown market');
let r=dailyPlan(x,{position:1},{dev:0},1);check(!r.project&&r.status==='住宅資金確保を優先','housing pause');
r=dailyPlan({...x,trade:'normal',lev:30,bond:70,cash:0,bondCash:0},{position:0,retreat:{dest:'bond'}},{dev:0},1);check(r.project.aLev===0,'housing pause does not block retreat sale');
`);console.log('Allocation display and manual housing pause tests passed');

vm.runInNewContext(src+'\n'+`
if(conciseLine({name:'退避中の新規積立は円現金',detail:'株式には使わない。',amount:20},false).detail!=='')throw Error('routine note');
const exit=conciseLine({name:'レバナス全額売却',detail:'取得原価不明・税引前概算',amount:20},false);if(exit.name!=='auレバナス 全売却'||!exit.detail.includes('15:30')||!exit.detail.includes('買付余力')||!exit.detail.includes('税引前概算'))throw Error('fund settlement guidance');
if(conciseLine({name:'判定保留',detail:'市場データを確認',amount:null},true).detail!=='市場データを確認')throw Error('blocked warning');
`);console.log('Concise presentation tests passed');

vm.runInNewContext(src+'\n'+`
const check=(v,m)=>{if(!v)throw Error(m)};
const q={dev:0,trigger:false},on={position:1},off={position:0,retreat:{dest:'bond'}};
const x={lev:0,bond:70,cash:30,profit:10,bondCash:0,trade:'retreated',legacyOK:true,phase:'form',trim:'?',gain:'?',costL:null,costB:70,age:32,net:100};
let r=dailyPlan(x,on,q);let d=displayLines(r.lines,false);
check(d.length===1&&d[0].name==='2016 売却（不足分）'&&d[0].amount===70&&d[0].detail.includes('15:30'),'recovery: ETF sell, not committed fund buy');
r=dailyPlan({...x,bond:0,cash:100,bondCash:70,trade:'recovering'},on,q);d=displayLines(r.lines,false);
check(d.length===1&&d[0].name==='auレバナス 購入'&&d[0].amount===90&&r.project.aWait===10,'same-day confirmed cash re-entry: one combined order; protected cash');
r=dailyPlan({...x,lev:60,bond:0,cash:0,profit:0,trade:'normal'},off,q);d=displayLines(r.lines,false);
check(d[0].name==='auレバナス 全売却'&&d[0].amount===60,'retreat fund sell first');
r=dailyPlan({...x,lev:0,bond:0,cash:60,profit:0,bondCash:60},off,q);d=displayLines(r.lines,false);
check(d[0].name==='2016 購入'&&d[0].amount===60,'settled buying-power to ETF');
r=dailyPlan({...x,trade:'pending'},on,q);check(!r.project,'pending blocks duplicate');
`);console.log('v5 r2 product and same-day restoration display tests passed');

vm.runInNewContext(src+'\n'+`
const base={lev:80,bond:20,cash:0,profit:0,bondCash:0,trade:'normal',phase:'form',legacyOK:true,trim:'yes',gain:'no',costL:80,costB:20,age:48};
const plan=net=>dailyPlan({...base,net},{position:1},{dev:0,trigger:false});
if(!plan(19999.99).project || plan(20000).project || !plan(20000).status.includes('不可逆')) throw Error('v5 r4 boundary');
`);
require('./test-retreat-v5r3.js');

