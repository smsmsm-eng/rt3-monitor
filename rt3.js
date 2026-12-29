function rows(raw,n,vol=false){let a=Array.isArray(raw)?raw:[];a=[...new Map(a.filter(x=>Array.isArray(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x[0])&&Number.isFinite(+x[1])&&+x[1]>0).map(x=>[x[0],+x[1]])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));let out=[],sum=0,ret=[];for(let i=0;i<a.length;i++){let [d,p]=a[i];sum+=p;if(i>=n)sum-=a[i-n][1];if(vol&&i>0)ret.push(Math.log(p/a[i-1][1]));if(ret.length>15)ret.shift();let v=null;if(vol&&ret.length===15){let mean=ret.reduce((s,x)=>s+x,0)/15;v=Math.sqrt(ret.reduce((s,x)=>s+(x-mean)**2,0)/14*252)*100}let m=i>=n-1?sum/n:null;out.push({d,p,m,dev:m?(p/m-1)*100:null,v})}return out}

function stepState(st,s,n,ff){
 const ds=s.dev<=-5?true:s.dev>=2.5?false:st.ds;
 const count=ds===true?st.count+1:0;
 let {off,vol,em}=st;
 if(s.dev>=2.5)off=false;else if(count>=10&&Number.isFinite(ff)&&ff>3)off=true;
 if(n&&Number.isFinite(n.v)&&Number.isFinite(n.dev)){
  if(n.v>60)em=true;else if(n.v<55)em=false;
  if(n.v<25)vol=false;else if(n.dev< -2.5&&n.v>30)vol=true;
 }
 return {ds,count,off,vol,em};
}
function bindRetreat(h,sp,data){
 const px=new Map(rows(data,1).map(x=>[x.d,x.p]));
 const prices=sp.map(x=>px.get(x.d));
 const byDate=new Map(sp.map((x,i)=>[x.d,i]));
 let lock=null;
 for(const z of h){
  const i=byDate.get(z.d);
  // Preserve the original summation order at the decision threshold.
  let sum=0;
  for(let j=i-199;j<=i;j++){
   if(!Number.isFinite(prices[j])){sum=null;break;}
   sum+=prices[j];
  }
  const ma=sum===null?null:sum/200;
  const p=prices[i];
  z.bondNow=ma?{date:z.d,p,ma}:null;
  if(z.position===1)lock=null;
  if(z.position===0&&!lock){
   lock={date:z.d,quote:z.bondNow,dest:!ma?'pending':p>=ma?'bond':'cash'};
  }
  z.retreat=lock;
 }
}
function bondText(z){
 if(!z)return '';
 const r=z.retreat,b=z.bondNow;
 const info=q=>'指数 '+q.p.toFixed(3)+' ／ 200DMA '+q.ma.toFixed(3)+' ／ '+((q.p/q.ma-1)*100).toFixed(2)+'%';
 const today='今日退避する場合（'+z.d+' 米国終値・参考） '+(b?(b.p>=b.ma?'2016（米国債）':'円現金')+' ｜ '+info(b):'データ不足・判定保留');
 const fixed=!r?(z.position===1?'退避なし':'判定保留'):r.date+' 開始 ／ '+(r.dest==='pending'?'判定保留・売却代金は円で待機':(r.dest==='cash'?'円現金':'2016（米国債）')+'・全解除まで固定 ｜ '+info(r.quote));
 return '現在の確定退避先　'+fixed+'\n'+today;
}
function calculate(m){
 const sp=rows(m.SPX,150),nd=rows(m.NDX,200,true),ql=rows(m.QLD,50),nm=new Map(nd.map(x=>[x.d,x]));
 const ff=(m.DFF||[]).filter(x=>Array.isArray(x)&&x[1]!==null&&x[1]!==''&&Number.isFinite(+x[1])).sort((a,b)=>a[0].localeCompare(b[0]));
 let j=0,f=null,st={ds:null,count:0,off:false,vol:false,em:false},h=[];
 for(const s of sp){while(j<ff.length&&ff[j][0]<s.d)f=ff[j++];if(s.dev===null)continue;const n=nm.get(s.d);st=stepState(st,s,n,f?+f[1]:NaN);const valid=!!n&&Number.isFinite(n.v)&&Number.isFinite(n.dev)&&f!==null&&st.ds!==null;h.push({...s,...st,nd:n,ff:f,position:valid?(st.off||st.vol||st.em?0:1):null});}
 let armed=true;for(const q of ql){q.trigger=false;if(q.dev===null)continue;if(armed&&q.dev>=10){q.trigger=true;armed=false;}else if(q.dev<10)armed=true;}
 bindRetreat(h,sp,m.BOND);return {sp,nd,ql,h};
}
function phaseTarget(p){return p==='form'?1:p==='late'?.5:null;}
function amountPlan(a,z,q){
 const p={...a},lines=[],tax={sum:0,unknown:false},T=phaseTarget(a.phase);
 const say=(name,amount=null,detail='')=>lines.push({name,amount,detail});
 const result=(status,project=true)=>({status,lines,tax,project:project?p:null});
 const hold=(status,detail)=>{say(status,null,detail);return result(status,false)};
 const cashTotal=()=>p.aLev+p.aBond+p.aCash+p.aRetCash+p.aWait;
 const rate=(id,cost)=>p[id]>0&&Number.isFinite(p[cost])?Math.max(0,1-p[cost]/p[id])*.20315:0;
 function sale(id,cost,x,to,label){x=Math.min(p[id],Math.max(0,x));if(x<=1e-8)return;const base=p[id],known=Number.isFinite(p[cost]),t=x*rate(id,cost);tax.sum+=t;tax.unknown||=!known;p[id]-=x;p[to]+=x-t;if(known)p[cost]*=1-x/base;say(label,x,known?'概算税額 '+t.toFixed(2)+'万円。受取額を確認。':'取得原価不明・税引前概算。受取額を確認。');}
 function move(from,to,x,label){x=Math.min(p[from],Math.max(0,x));if(x<=1e-8)return;p[from]-=x;p[to]+=x;say(label,x);}
 if(!z||![0,1].includes(z.position)||T===null)return hold('判定保留','市場データ・運用段階を確認。');
 if(['aLev','aBond','aCash','aRetCash','aWait','aUnassigned'].some(k=>!Number.isFinite(a[k])||a[k]<0))return hold('残高確認','未入力と保有なし（0）を区別して全項目を入力。');
 if(a.heldLev==='pending')return hold('受渡待ち','重複注文せず実残高確定後に再計算。');
 if(!['0','1','recovering'].includes(a.heldLev)||a.heldLev==='0'&&a.aLev>0)return hold('保有状態確認','通常保有か全額退避済か、評価額との整合を確認。');
 if(z.position===0){
   const dest=z.retreat?.dest;
   if(a.aLev>0)sale('aLev','aCostL',p.aLev,'aCash','レバナス全額売却');
   if(dest==='cash'&&p.aBond>0)sale('aBond','aCostB',p.aBond,'aCash','2016 全売却（円現金へ）');
   if(dest!=='bond'||a.aLev>0){
     const msg=dest==='cash'?'円現金で待機（米国債の買付なし）':dest==='bond'?'買付余力反映後に2016購入':'判定日データ確認まで円で待機。2016の売買は保留';
     say(msg);
     return result('全額退避：'+msg);
   }
 }

 if(a.phase==='form'&&a.aNetTotal>=20000)return hold('保全期への不可逆移行','税引後2億円到達。設定で保全期に変更し一度限りの配分調整を確認。');
 if(!['yes','no'].includes(a.aFirst))return hold('初回投資状態確認','新戦略で初回投資を実行したか選択。');
 if(a.aFirst==='yes'&&a.aLev>0)return hold('初回状態不一致','既にレバナスを保有中。初回状態を確認。');
 if(z.position===0){move('aCash','aBond',p.aCash,'売却代金・初期待機資金：為替ヘッジ付き7〜10年米国債購入');if(p.aRetCash>0)say('退避中の新規積立は円現金のまま',p.aRetCash,'債券購入・株式購入に使わない。');return result('全額退避継続・株式購入なし');}
 if(a.phase==='late'&&!['yes','done'].includes(a.aMonthly))return hold('保全期移行確認','移行調整の未実施／実施済を確認。');
 if(a.phase==='late'&&a.aMonthly==='yes'&&p.aLev>T*cashTotal()+1e-8){
  const x=(p.aLev-T*cashTotal())/(1-T*rate('aLev','aCostL'));
  sale('aLev','aCostL',x,'aCash','保全期移行：50%超過分の売却');return result('一方向の移行調整・買付余力反映後に2016へ');
 }
 if(a.aFirst==='yes'||['0','recovering'].includes(a.heldLev)){
  const first=a.aFirst==='yes',R=T,need=Math.max(0,R*cashTotal()-p.aLev);
  const free=p.aRetCash+p.aCash;
  // Cash is counted first; sell the ETF shortfall, then re-enter cash and order the fund on the same eligible day.
   if(need>free+1e-8&&p.aBond>0){
   const r=rate('aBond','aCostB'),x=Math.min(p.aBond,(need-free)/(1-r+R*r));
   sale('aBond','aCostB',x,'aCash','初回／復帰準備：不足分の債券売却');return result('2016売却後、買付余力と実残高を確認して同日再計算。復帰途中なら状態を維持。');
  }
  move('aRetCash','aLev',need,first?'初回：退避中積立現金からレバナス購入':'復帰：退避中積立現金からレバナス購入');
  move('aCash','aLev',Math.max(0,need-(p.aLev-a.aLev)),first?'初回：目標'+(T*100)+'%までレバナス購入':'復帰：目標までレバナス購入');
  move('aCash','aBond',p.aCash,'残額をヘッジ付き7〜10年米国債へ');
  move('aRetCash','aBond',p.aRetCash,'復帰後の非株式目標分を債券へ');
  return result('約定・残高反映後に初回状態・退避状態・実残高を更新');
 }
 if(a.phase==='late'&&a.aMonthly==='yes'){move('aCash','aBond',p.aCash,'移行調整残額を債券へ');move('aRetCash','aBond',p.aRetCash,'退避解除後の非株式残額を債券へ');return result('50%以下を確認し移行調整済に変更。既存債券を売って増額しない');}
 if(q?.trigger&&p.aLev>0&&a.aGain!=='no'){
  if(a.aGain!=='yes')return hold('利確条件確認','含み益あり・当日未実施の場合のみ1/3利確。');
  if(Number.isFinite(a.aCostL)&&a.aCostL>=p.aLev)return hold('含み益条件不一致','評価額・取得原価を確認。');
  sale('aLev','aCostL',p.aLev/3,'aWait','レバナス1/3利確');return result('注文中は未約定に設定。買付余力反映後に手取りを利確待機現金へ');
 }
 if(Number.isFinite(q?.dev)&&q.dev<=-5&&p.aWait>0){move('aWait','aLev',Math.min(p.aWait,Math.max(0,T*cashTotal()-p.aLev)),'押し目：利確待機現金から買付');return result('目標配分を上限。前回利確価格との比較なし');}
 // Include new deposits that dailyPlan allocates separately after priority actions.
 const capTotal=cashTotal()+(a.freshForCap||0);
 if(a.phase==='late'&&a.aMonthly==='done'&&a.heldLev==='1'&&p.aLev>.6*capTotal+1e-8){
   const excess=(p.aLev-T*capTotal)/(1-T*rate('aLev','aCostL'));
   sale('aLev','aCostL',excess,'aCash','保全期上限：60%超の売却');
   return result('保全期上限調整');
 }
 move('aCash','aBond',p.aCash,'運用待機現金を債券へ');move('aRetCash','aBond',p.aRetCash,'退避解除後の非株式残額を債券へ');return result('通常保有・既存債券からの増額なし');
}
function monthlyAmounts(a,z,C){
 const T=phaseTarget(a.phase);
 if(!z||![0,1].includes(z.position)||T===null||!Number.isFinite(C)||C<0)return null;
 if(['aLev','aBond','aCash','aRetCash','aWait','aUnassigned'].some(k=>!Number.isFinite(a[k])||a[k]<0))return null;
 if(a.heldLev!==String(z.position)||a.phase==='form'&&a.aNetTotal>=20000||a.phase==='late'&&a.aMonthly!=='done')return null;
 if(z.position===0)return {lev:0,bond:0,cash:C};
 if(a.aFirst!=='no')return null;
 const total=a.aLev+a.aBond+a.aCash+a.aRetCash+a.aWait,lev=Math.min(C,Math.max(0,T*(total+C)-a.aLev));return {lev,bond:C-lev,cash:0};
}
function subtractMonths(day,months){
 const d=new Date(day+'T12:00:00Z'),n=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-months);
 const end=new Date(d);end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0);d.setUTCDate(Math.min(n,end.getUTCDate()));return d.toISOString().slice(0,10);
}

function dailyPlan(x,z,q,houseShort=0){
 const hold=(status,detail)=>({status,lines:[{name:status,amount:null,detail}],tax:{sum:0,unknown:false},project:null});
 if(!z||![0,1].includes(z.position))return hold('市場判定待ち','最新市場データを確認してください。');
 if(!['first','normal','retreated','recovering','pending'].includes(x.trade))return hold('運用状態を選択','初回未投資・通常保有・退避済・復帰途中・注文未確定のいずれかを選択。');
 if(x.trade==='pending')return hold('注文・残高確認待ち','未約定注文を確認。約定・買付余力反映後に実残高と状態を更新し、重複注文を避ける。');
 if(!x.legacyOK)return hold('注文は保留｜残高の確認が必要です','auレバナス・2016の残高を確認してください。');
 if(![x.lev,x.bond,x.cash,x.profit,x.bondCash].every(v=>Number.isFinite(v)&&v>=0))return hold('残高を入力','保有なしは0。運用可能現金のみ入力し、用途別現金はその内数。');
 if(x.profit+x.bondCash>x.cash+1e-8)return hold('現金の内訳を確認','利確待機と配分待ちの合計が運用可能現金を超えています。');
 const fresh=Math.max(0,x.cash-x.profit-x.bondCash);
 const first=x.trade==='first', normal=x.trade==='normal', held=x.trade==='retreated'?'0':x.trade==='recovering'?'recovering':'1';
 const a={freshForCap:normal&&z.position===1?fresh:0,aLev:x.lev,aBond:x.bond,aCash:x.bondCash,aRetCash:normal&&z.position===1?0:fresh,aWait:x.profit,aUnassigned:0,aCostL:x.costL,aCostB:x.costB,aFirst:first?'yes':'no',aGain:x.gain,aMonthly:x.trim,phase:x.phase,heldLev:held,aNetTotal:x.net};
 if(houseShort>0&&!(z.position===0&&x.lev>0))return hold('住宅資金確保を優先','必要な現金を別に確保し、保留を解除してから再計算。');
 const r=amountPlan(a,z,q);
 if(!r.project)return r;
 // Ordinary contributions are not part of a rebalance or of the bond-sale/retreat pool.
 // Defer them if there is a higher-priority action; the actual balance must be re-entered.
 if(normal&&z.position===1&&fresh>1e-8){
   if(!r.lines.length){
     const m=monthlyAmounts(a,z,fresh);
     if(m){
       if(m.lev>1e-8)r.lines.push({name:'新規資金：レバナス購入',amount:m.lev,detail:''});
       if(m.bond>1e-8)r.lines.push({name:'新規資金：ヘッジ付き米国債購入',amount:m.bond,detail:''});
       r.project.aLev+=m.lev;r.project.aBond+=m.bond;r.status='新規資金を配分';
     }else r.project.aUnassigned+=fresh;
   }else {
     r.project.aUnassigned+=fresh;
     r.lines.push({name:'残りの新規資金は円現金のまま',amount:fresh,detail:'先の注文と買付余力を確認後に再計算してください。'});
   }
 }
 if(first&&z.position===0&&z.retreat?.dest==='bond'&&fresh>1e-8)r.lines.push({name:'初期待機資金は債券購入用の内数へ',amount:null,detail:'退避中の新規積立と区別してください。初期資金は債券、以後の積立は円現金。'});
 return r;
}
function migrateDaily(d){
 const v=d?.values||{},n=k=>v[k]!==undefined&&String(v[k]).trim()!==''&&Number.isFinite(+v[k])&&+v[k]>=0?+v[k]:null;
 const known=['aCash','aRetCash','aWait','aUnassigned'].every(k=>n(k)!==null||(k==='aRetCash'&&v[k]===undefined));
 const trade=v.heldLev==='pending'||v.heldBond==='pending'?'pending':v.aFirst==='yes'?'first':v.aFirst==='no'?({'0':'retreated','1':'normal','recovering':'recovering'}[v.heldLev]||'?'):'?';
 const total=known?['aCash','aRetCash','aWait','aUnassigned'].reduce((s,k)=>s+(n(k)||0),0):null;
 const str=x=>x===null||x===undefined?'':String(x);
 // Unassigned cash is not silently promoted to confirmed investable cash.
 // The user must affirm the migration before any instruction.
 const split=n('aCash');
 return {lev:str(n('aLev')),bond:str(n('aBond')),cash:str(total),profit:str(n('aWait')),bondCash:str(split),trade,phase:v.phase||'?',legacyOK:false,trim:v.aMonthly||'?',gain:v.aGain||'?',net:str(n('aNetTotal')),costL:str(n('aCostL')),costB:str(n('aCostB')),houseDate:v.aHouseDate||'',houseNeed:str(n('aHouseNeed')),houseReserve:str(n('aReserve'))};
}

function allocationTarget(x,z){
 if(!z||![0,1].includes(z.position)||!['form','late'].includes(x.phase))return null;
 if(![x.lev,x.bond,x.cash,x.profit,x.bondCash].every(v=>Number.isFinite(v)&&v>=0)||x.profit+x.bondCash>x.cash+1e-8)return null;
 const total=x.lev+x.bond+x.cash;
 if(z.position===0){
   if(z.retreat?.dest==='cash')return {lev:0,bond:0,cash:total,note:'全解除まで円現金。税・受渡前の参考配分。'};
   if(z.retreat?.dest!=='bond')return null;
   const cash=x.cash-x.bondCash;
   return {lev:0,bond:Math.max(0,total-cash),cash,note:'退避時の目標：株式0%。売却代金・初期待機資金は債券、退避中の積立・利確現金は円現金。税・受渡前の参考配分。'};
 }
 const t=phaseTarget(x.phase);
 if(!Number.isFinite(t)||!['first','normal','retreated','recovering','pending'].includes(x.trade))return null;
 const cash=x.profit,lev=Math.min(t*total,total-cash);
 return {lev,bond:Math.max(0,total-lev-cash),cash,note:(x.phase==='late'?'保全期50%':'形成期100%')+'目標。利確現金は押し目専用として残す。保全期の通常保有時のみ60%超で50%へ調整。'};
}


function conciseLine(v,blocked){
  if(blocked)return {...v};
  const n=v.name;let name=n,detail='',key='';
  if(n.startsWith('退避中の新規積立'))name='退避中の積立：円現金';
  else if(n.startsWith('初期待機資金は債券購入用'))name='初期待機資金を入力';
  else if(n.startsWith('残りの新規資金は円現金'))name='残りの新規資金：円現金';
  else if(n==='レバナス全額売却'){name='auレバナス 全売却';detail='15:30まで・全売却。退避先と実際の買付余力を確認。';}
  else if(n.includes('1/3利確')){name='auレバナス 1/3利確';detail='15:30まで・保有口数の1/3を売却。約定反映後に利確済へ。';}
  else if(n==='保全期上限：60%超の売却'){name='auレバナス 売却（60%超→50%）';detail='判定日の残高と未約定注文を確認。15:30までに売却後、運用状態を「注文中・残高未反映」に変更。買付余力反映後、手取額を配分待ち現金に入力して2016を購入。';}
  else if(n.includes('超過分の売却')){name='auレバナス 売却（保全期調整）';detail='15:30まで。買付余力反映後に2016購入。';}
  else if(n.startsWith('2016 全売却')){detail='円現金で待機。約定後に残高を更新。';}
  else if(n.includes('債券売却')){name='2016 売却（不足分）';detail='9:30〜11:30目安・最良買気配で指値。約定後に残高と買付余力を更新・再計算し、15:30までにauレバナス購入。';}
  else if(n.includes('レバナス購入')||n.includes('押し目：')||n==='復帰：その他運用待機現金から購入'){
    key='lev-buy';name='auレバナス 購入';detail='15:30まで・金額指定。翌営業日約定。';
  }
  else if(n.includes('米国債')||n.includes('債券へ')){
    key='bond-buy';name='2016 購入';detail='9:30〜11:30目安・最良売気配で指値。';
  }
  if(v.detail.includes('取得原価不明'))detail+=(detail?' ／ ':'')+'税引前概算';
  return {...v,name,detail,key};
}
function displayLines(lines,blocked){
  const out=[];
  for(const raw of lines){
    const v=conciseLine(raw,blocked),prior=v.key&&out.find(x=>x.key===v.key);
    if(prior&&Number.isFinite(v.amount)&&Number.isFinite(prior.amount))prior.amount+=v.amount;
    else out.push(v);
  }
  return out;
}

// v5 browser monitor
function boot(){
 const $=id=>document.getElementById(id),key='rt3.monitor.daily.v1',oldKey='rt3.monitor.input.v11',money=x=>Number.isFinite(x)?x.toLocaleString('ja-JP',{maximumFractionDigits:2})+'万円':'未入力',pct=x=>Number.isFinite(x)?(x>=0?'+':'')+x.toFixed(2)+'%':'不明';
 const text=(id,v)=>$(id).textContent=v;
 const ids=['net','lev','bond','cash','profit','bondCash','trade','phase','legacyOK','trim','gain','costL','costB','houseHold'];
 const numbers=['net','lev','bond','cash','profit','bondCash','costL','costB'];const checks=['legacyOK','houseHold'];
 let model=null,ready=false,latest=null,cutoff='',phaseLocked=false,gainDay='',refreshing=false;
 function num(k){const v=$(k).value.trim();return v!==''&&Number.isFinite(+v)&&+v>=0?+v:null}
 function amounts(){const x={};for(const k of ids)x[k]=numbers.includes(k)?num(k):checks.includes(k)?$(k).checked:$(k).value;if(gainDay!==latest?.d)x.gain='?';return x;}
 function houseShort(x){return x.houseHold?1:0}
 function save(){if(!$('save').checked)return;try{const values=Object.fromEntries(ids.map(k=>[k,checks.includes(k)?$(k).checked:$(k).value]));localStorage.setItem(key,JSON.stringify({values,phaseLocked,gainDay,period:$('period').value,productVersion:2}));text('saved','保存済み');}catch{text('saved','端末内保存に失敗しました。');}}
 function restore(){try{const raw=localStorage.getItem(key);let d;if(raw){d=JSON.parse(raw);}else{const old=localStorage.getItem(oldKey);if(!old)return;const o=JSON.parse(old);d={values:migrateDaily(o),phaseLocked:o.phaseLocked,gainDay:o.gainDay,period:o.period};$('settings').open=true;}
 for(const k of ids){if(checks.includes(k))$(k).checked=d.values?.[k]===true;else if(typeof d.values?.[k]==='string')$(k).value=d.values[k];}
 if(d.productVersion!==2&&$('legacyOK').checked){$('legacyOK').checked=false;$('settings').open=true;text('migration','使用商品を確認してください（auレバナス・2016）。残高は引継ぎ済み。');}
  const prior=d.values||{};if(!Object.prototype.hasOwnProperty.call(prior,'houseHold')&&prior.houseDate&&Number(prior.houseNeed)>Number(prior.houseReserve)&&new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})>=subtractMonths(prior.houseDate,6))$('houseHold').checked=true;
 phaseLocked=d.phaseLocked===true||$('phase').value==='late';if(phaseLocked)$('phase').value='late';gainDay=d.gainDay||'';if([...$('period').options].some(o=>o.value===d.period))$('period').value=d.period;$('save').checked=true;
 }catch{text('migration','残高を再入力してください。');}}
 function row(parent,name,value,detail=''){const d=document.createElement('div');d.className='row';const l=document.createElement('span');l.textContent=name;d.append(l);if(value!==null){const b=document.createElement('strong');b.textContent=value;d.append(b)}parent.append(d);if(detail){const p=document.createElement('p');p.className='muted';p.textContent=detail;parent.append(p)}}
 function displayAlloc(parent,parts,note=''){
 parent.replaceChildren();const valid=parts.every(x=>Number.isFinite(x[1])&&x[1]>=0),sum=valid?parts.reduce((s,x)=>s+x[1],0):0;
 const bar=document.createElement('div');bar.className='allocbar';bar.setAttribute('role','img');bar.setAttribute('aria-label',valid&&sum>0?parts.map(([n,v])=>n+' '+(100*v/sum).toFixed(1)+'%').join('、'):'残高未入力または0');
 if(valid&&sum>0){for(const [name,v,c] of parts)if(v>0){const s=document.createElement('span');s.style.width=100*v/sum+'%';s.style.background=c;s.title=name;const ratio=v/sum,label=ratio>=.33?name.replace('（米国債）',''):name==='運用現金'?'現金':name.startsWith('2016')?'2016':'レバナス';
 s.textContent=ratio>=.24?label+'\n'+(100*ratio).toFixed(0)+'%':ratio>=.15?(100*ratio).toFixed(0)+'%':'';bar.append(s)}}else{const s=document.createElement('span');s.className='emptybar';s.textContent=valid?'残高0':'残高確認待ち';bar.append(s)}parent.append(bar);
 const table=document.createElement('div');table.className='allocvalues';
 for(const [name,v,c] of parts){const item=document.createElement('div'),n=document.createElement('small'),dot=document.createElement('i'),p=document.createElement('strong'),m=document.createElement('span');dot.style.background=c;n.append(dot,name);p.textContent=valid&&sum>0?(100*v/sum).toFixed(1)+'%':'—';m.textContent=money(v);item.append(n,p,m);table.append(item)}parent.append(table);
 const caption=document.createElement('p');caption.className='muted allocnote';caption.textContent=(valid?'合計 '+money(sum):'')+(note?(valid?' ／ ':'')+note:'');parent.append(caption);
 }
 const parts=(l,b,c)=>[['auレバナス',l,'#51caff'],['2016（米国債）',b,'#ffc54d'],['運用現金',c,'#c4a2ff']];
 function render(){const x=amounts(),z=latest,q=model?.ql.at(-1);
 $('gainBox').hidden=!(ready&&z?.position===1&&q?.trigger&&x.lev>0&&x.trade==='normal');
 text('phaseNotice',x.phase==='late'?'保全期｜60%超で50%へ調整。下限なし。形成期には戻りません。':x.net>=20000?'税引後2億円に到達。設定で保全期を選び、移行調整の状況を確認してください。退避中は退避を優先。':'税引後総金融資産が一度でも2億円に達したら、設定で保全期に変更してください。');
 $('trimBox').hidden=x.phase!=='late';$('phase').disabled=phaseLocked;
 $('cashDetails').open=$('cashDetails').open||!!(x.profit||x.bondCash);

 displayAlloc($('actual'),parts(x.lev,x.bond,x.cash));if(x.phase==='late'&&x.trim==='done'&&x.trade==='normal'&&z?.position===1){
 const info=document.createElement('p');info.className='muted';info.textContent='保全期　60%超で50%へ調整 ／ 下限なし。判定日の残高を確認してください。';$('actual').append(info);
 }
 const tiles=$('tiles');tiles.replaceChildren();
 $('bondDecision').style.whiteSpace='pre-line';
 text('bondDecision',(ready?'':refreshing?'更新中・参考 ':'参考・注文保留 ')+bondText(z));
 if(z){for(const [n,v,note] of [['SPX 150DMA',pct(z.dev),'SELL '+z.count+'営業日'],['FF金利',Number.isFinite(+z.ff?.[1])?(+z.ff[1]).toFixed(2)+'%':'不明','3%超'],['NDX 200DMA',pct(z.nd?.dev),'発動条件 −2.5未満'],['NDX 15日ボラ',Number.isFinite(z.nd?.v)?z.nd.v.toFixed(2)+'%':'不明','30/25・60/55'],['QLD 50DMA',pct(q?.dev),q?.trigger?'新規利確':'＋10 / −5'],['米国債 200DMA',z.bondNow?pct((z.bondNow.p/z.bondNow.ma-1)*100):'不明',!z.bondNow?'判定保留':z.bondNow.p>=z.bondNow.ma?'新規退避なら2016':'新規退避なら円現金']]){const t=document.createElement('div');t.className='tile';const k=document.createElement('small');k.textContent=n;const v1=document.createElement('div');v1.className='num';v1.textContent=v;const s=document.createElement('small');s.textContent=note;t.append(k,v1,s);tiles.append(t);}
 text('reason',(ready?'市場判定：':'参考（注文不可）：')+([z.off?'通常DMA退避':null,z.vol?'ボラ全額退避':null,z.em?'緊急全額退避':null].filter(Boolean).join('・')||(z.position===1?'通常保有':'確認中'))+(z.retreat?' ／ 固定先 '+(z.retreat.dest==='cash'?'円現金':z.retreat.dest==='bond'?'2016（米国債）':'判定保留'):''));}
 const d=$('orders'),project=$('project');d.replaceChildren();project.replaceChildren();
 const quick=$('quick'),check=$('productCheck');
 $('checkHome').append(check);quick.replaceChildren();project.parentElement.hidden=true;
 function edit(label,id){
 const btn=document.createElement('button');btn.textContent=label;
 btn.onclick=()=>{const target=$(id);for(let e=target;e;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true;
 target.focus({preventScroll:true});target.scrollIntoView({block:'center'})};quick.append(btn);
 }
 if(!ready){text('status',refreshing?'市場データを確認中':'注文は保留｜最新データを確認してください');return;}
 const r=dailyPlan(x,z,q,houseShort(x));
 if(!r.project){
 const missing=['lev','bond','cash','profit','bondCash'].find(k=>!Number.isFinite(x[k]));
 if(!x.legacyOK&&r.status.startsWith('注文は保留')&&!missing){
 text('status','注文前に入力残高を確認');
 const note=document.createElement('p');note.textContent='入力済み：レバナス '+money(x.lev)+' ／ 2016 '+money(x.bond)+' ／ 現金 '+money(x.cash);
 quick.append(note,check);edit('残高を修正する','lev');return;
 }
 if(missing&&x.trade!=='pending'&&x.trade!=='?'){
 text('status','残高を入力してください（入力後に判定）');edit('残高を入力（保有なしは0）',missing);return;
 }
 const fields={'運用状態を選択':'trade','注文・残高確認待ち':'trade','現金の内訳を確認':'bondCash','判定保留':'phase','保全期への不可逆移行':'phase','保全期移行確認':'trim','利確条件確認':'gain','含み益条件不一致':'costL','住宅資金確保を優先':'houseHold','保有状態確認':'trade','初回状態不一致':'trade'};
 const field=fields[r.status]||'lev';
 text('status',r.status==='運用状態を選択'?'運用状態を選択してください':x.trade==='pending'?'追加注文せず、約定と残高反映を待つ':'注文は保留｜'+(r.status==='判定保留'?'運用段階を選択':r.status));
 const msg=document.createElement('p');msg.textContent=r.lines[0]?.detail||'';d.append(msg);
 edit(({trade:'運用状態を変更',phase:'運用段階を選択',trim:'移行調整の状況を入力',gain:'利確条件を入力',bondCash:'現金の内訳を編集',costL:'取得原価を確認',houseHold:'住宅資金の設定を確認'})[field]||'残高を編集',field);return;
 }
 const lines=displayLines(r.lines,false);
 const trades=lines.filter(v=>Number.isFinite(v.amount)&&/購入|売却|利確/.test(v.name));
 const split=x.trade==='first'&&lines.some(v=>v.name==='初期待機資金を入力');
 const pending=z.position===0&&z.retreat?.dest==='pending';
 text('status',trades.length>1?'今日は'+trades.length+'件の注文':trades.length?trades[0].name+'　'+money(trades[0].amount):split?'初期待機資金の内訳を入力':pending?'債券の注文は保留':r.status.startsWith('50%以下')?'移行調整の完了を記録':'今日は売買なし');
 for(const v of lines){
 if(trades.length===1&&v===trades[0]){const p=document.createElement('p');p.textContent=v.detail||'約定後に残高を更新してください。';d.append(p);continue}
 if(split&&v.name.startsWith('退避中の積立'))continue;
 if(v.name==='初期待機資金を入力')continue;
 row(d,v.name,v.amount===null?null:money(v.amount),v.detail);
 }
 if(split){const p=document.createElement('p');p.textContent='初期資金と売却代金だけを「配分待ち現金」に入力してください。退避中の新規積立は円現金で待機します。';quick.append(p);edit('配分待ち現金を入力','bondCash')}
 if(r.status.startsWith('50%以下'))edit('移行調整の状況を更新','trim');
 project.parentElement.hidden=!trades.length;
 if(r.project){const p=r.project;displayAlloc(project,parts(p.aLev,p.aBond,p.aCash+p.aRetCash+p.aWait+p.aUnassigned),r.tax.unknown?'税引前':'');if(r.tax.sum>0)row(project,'概算税額',money(r.tax.sum)+(r.tax.unknown?'＋不明分':''));}else text('project','確認待ち');
 }
 const state=z=>!z||z.position===null?'':z.off?'dma':z.em?'em':z.vol?'vol':z.count?'warn':'';
 const style={dma:['#ed6169','DMA全額退避'],em:['#b18af4','緊急全額退避'],vol:['#f39a45','ボラ全額退避'],warn:['#e9c84f','SELL継続']};
 function chart(title,data,k,refs,hmap){const div=document.createElement('div');div.className='chart';const h=document.createElement('h3');h.textContent=title;div.append(h);const bond=k==='bondDev';let a=bond?data:data.filter(x=>Number.isFinite(x[k]));const period=$('period').value;if(period!=='all')a=a.slice(-Number(period||63));if(!a.some(t=>Number.isFinite(t[k]))){div.append('指定期間のデータなし');return div;}
 const end=a.at(-1),v=document.createElement('div');v.className='num';v.textContent=pct(end[k])+'　'+end.d;div.append(v);const read=document.createElement('p');read.className='readout muted';read.textContent='左右になぞって日付・値を確認';div.append(read);
 const W=360,H=190,L=48,R=350,T=12,B=158,all=[0,...a.map(x=>x[k]).filter(Number.isFinite),...refs],min=Math.min(...all),max=Math.max(...all),pad=Math.max(.5,(max-min)*.1),lo=min-pad,hi=max+pad,x=i=>L+(R-L)*i/Math.max(1,a.length-1),y=v=>T+(hi-v)/(hi-lo)*(B-T);
 let s='<svg viewBox="0 0 360 190" role="img" aria-label="指標推移">';
 const ticks=[...new Set([0,...refs])].sort((a,b)=>b-a);
 const step=[.1,.2,.5,1,2,5,10,20,50,100,200,500].find(n=>n>=(hi-lo)/6)||1000;
 for(let t=Math.ceil(lo/step);t<=Math.floor(hi/step);t++){
   const n=+(t*step).toFixed(3);
   if(ticks.every(q=>Math.abs(y(n)-y(q))>=15))ticks.push(n);
 }
 for(const n of ticks)if(n&&!refs.includes(n))s+='<path d="M48 '+y(n)+'H350" stroke="#53677a" opacity=".4"/>';
 if(bond){
 for(const [top,bottom,color] of [[T,y(0),'#36ce91'],[y(0),B,'#ff626e']])
 s+='<rect x="'+L+'" y="'+top+'" width="'+(R-L)+'" height="'+(bottom-top)+'" fill="'+color+'" opacity=".19"/>';
 }else{
 let runs=[];for(let i=0;i<a.length;i++){const z=hmap.get(a[i].d),st=state(z);if(!st)continue;const l=i?(x(i-1)+x(i))/2:L,r=i<a.length-1?(x(i)+x(i+1))/2:R,p=runs.at(-1);if(p&&p.st===st&&Math.abs(p.r-l)<.01)p.r=r;else runs.push({st,l,r});}for(const r of runs)s+='<rect x="'+r.l+'" y="'+T+'" width="'+Math.max(.3,r.r-r.l)+'" height="'+(B-T)+'" fill="'+style[r.st][0]+'" opacity=".22"/>';
 }
 for(const ref of new Set([0,...refs]))s+='<line x1="'+L+'" x2="'+R+'" y1="'+y(ref)+'" y2="'+y(ref)+'" stroke="#e8bd78" stroke-dasharray="4 4"/>';
 const labels=ticks.sort((a,b)=>b-a).map(n=>({n,pos:y(n)}));
 labels.forEach((l,i)=>{if(i)l.pos=Math.max(l.pos,labels[i-1].pos+13)});
 for(let i=labels.length-1;i>=0;i--)labels[i].pos=Math.min(labels[i].pos,labels[i+1]?.pos-13||B);
 for(const {n,pos} of labels){
   const c=refs.includes(n)||!n?'#ffe09c':'#a9bed0';
   s+='<path d="M42 '+pos+'L48 '+y(n)+'" stroke="'+c+'"/><text x="40" y="'+(pos+4)+'" font-size="11" fill="'+c+'" text-anchor="end">'+n+'%</text>';
 }
 if(bond){
 let path='',pen=false;
 a.forEach((row,i)=>{if(!Number.isFinite(row[k])){pen=false;return}
 path+=(pen?'L':'M')+x(i).toFixed(2)+' '+y(row[k]).toFixed(2)+'h0';pen=true});
 s+='<path d="'+path+'" stroke="#a6d5ff" stroke-width="2" stroke-linecap="round" fill="none"/>';
 }else{
 const stride=Math.max(1,Math.floor(a.length/1000)),indices=[];for(let i=0;i<a.length;i+=stride)indices.push(i);if(indices.at(-1)!==a.length-1)indices.push(a.length-1);s+='<polyline points="'+indices.map(i=>x(i).toFixed(2)+','+y(a[i][k]).toFixed(2)).join(' ')+'" fill="none" stroke="#83baff" stroke-width="2"/>';
 }
 for(let i=bond?0:1;i<a.length;i++){const z=hmap.get(a[i].d),prev=hmap.get(a[i-1]?.d);if(bond?z?.retreat?.date===a[i].d:z?.position===0&&prev?.position===1){const c=bond?'#ffe08b':style[state(z)]?.[0]||'#ed6169';s+='<path d="M '+(x(i)-3)+' '+T+' L '+(x(i)+3)+' '+T+' L '+x(i)+' '+(T+6)+' Z" fill="'+c+'" />';}}
 const raw=bond?'債券指数':k==='val'?'':title.split(' ')[0],ma=k==='dev'||bond;
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:bond?3:2}):'—';
 // Keep each field in the same row while scrubbing, including before first touch.
 read.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;font-size:13px;font-variant-numeric:tabular-nums;line-height:1.5';
 const cells=Array.from({length:2+Number(!!raw)+Number(ma)+Number(bond)},()=>{
   const cell=document.createElement('span');
   cell.style.whiteSpace='nowrap';
   read.append(cell);
   return cell;
 });
 if(ma)read.style.gridTemplateColumns='auto auto';
 if(bond)cells.at(-1).style.gridColumn='1/-1';
 function showPoint(q){
   cells[0].textContent=q.d;
   cells[1].textContent=pct(q[k]);
   if(raw)cells[2].textContent=raw+' '+fmt(q.p);
   if(ma)cells[3].textContent=(raw==='QLD'?50:raw==='SPX'?150:200)+'DMA '+fmt(q.m);
   if(bond)cells[4].textContent=Number.isFinite(q[k])?(q[k]>=0?'2016':'円現金'):'—';
 }
 showPoint(end);
 let bottom=B;
 if(raw){
   bottom=254;
   const values=a.flatMap(q=>ma?[q.p,q.m]:[q.p]).filter(Number.isFinite);
   const low=Math.min(...values),high=Math.max(...values),py=n=>high===low?218:bottom-72*(n-low)/(high-low);
   s=s.replace('360 190','360 282');
   s+='<text x="48" y="174" font-size="11" fill="#57e5bd">'+raw+'</text>';
   if(ma)s+='<text x="144" y="174" font-size="11" fill="#d1afff">'+(raw==='QLD'?50:raw==='SPX'?150:200)+'DMA</text>';
   for(const n of new Set([low,high]))s+='<path d="M48 '+py(n)+'H350" stroke="#53677a"/><text x="44" y="'+(py(n)+3)+'" text-anchor="end" font-size="10" fill="#bfd3e6">'+Number(n.toPrecision(5))+'</text>';
   for(const field of ma?['p','m']:['p']){
     let path='',pen=false;
     a.forEach((q,i)=>{if(!Number.isFinite(q[field])){pen=false;return}
       path+=(pen?'L':'M')+x(i).toFixed(2)+' '+py(q[field]).toFixed(2)+'h0';pen=true});
     s+='<path d="'+path+'" stroke="'+(field==='p'?'#57e5bd':'#d1afff')+'" stroke-width="1.6" stroke-linecap="round" fill="none"/>';
   }
 }
 s+='<text x="'+L+'" y="'+(bottom+18)+'" fill="#a9bed0" font-size="10">'+a[0].d+'</text><text x="'+R+'" y="'+(bottom+18)+'" fill="#a9bed0" font-size="10" text-anchor="end">'+end.d+'</text><line id="cursor" x1="0" x2="0" y1="'+T+'" y2="'+bottom+'" stroke="white" opacity="0"/></svg>';const host=document.createElement('div');host.innerHTML=s;div.append(host);const svg=host.querySelector('svg'),cursor=host.querySelector('#cursor');function inspect(e){const r=svg.getBoundingClientRect();if(!r.width)return;const i=Math.max(0,Math.min(a.length-1,Math.round(((e.clientX-r.left)/r.width*W-L)/(R-L)*(a.length-1))));cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));cursor.setAttribute('opacity',.8);showPoint(a[i]);}svg.addEventListener('pointerdown',inspect);svg.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)inspect(e)});const leg=document.createElement('div');leg.className='legend';for(const [c,n] of (bond?[['#36ce91','0%以上 2016'],['#ff626e','0%未満 円現金']]:Object.values(style))){const l=document.createElement('span'),i=document.createElement('i');i.style.background=c;l.append(i,n);leg.append(l)}const reftext=document.createElement('small');reftext.textContent=bond?'▼ 退避開始　色は各日の参考判定。退避先は開始時に固定。過去の退避も開始日の200日平均で判定。':'閾値：'+refs.join(' / ')+'%　▼退避成立';div.append(leg,reftext);return div;}
 function draw(){const d=$('charts');d.replaceChildren();if(!model)return;const hmap=new Map(model.h.map(z=>[z.d,z]));for(const a of [['SPX 150DMA乖離率',model.sp,'dev',[-5,2.5]],['NDX 15日実現ボラ',model.nd,'v',[25,30,55,60]],['NDX 200DMA乖離率',model.nd,'dev',[-2.5]],['QLD 50DMA乖離率',model.ql,'dev',[-5,10]],['米国債7〜10年（円ヘッジ後）200DMA乖離率',model.h.map(z=>({d:z.d,p:z.bondNow?.p,m:z.bondNow?.ma,bondDev:z.bondNow?(z.bondNow.p/z.bondNow.ma-1)*100:null})),'bondDev',[0]],['FF実効金利',model.h.filter(z=>z.ff).map(z=>({d:z.d,val:+z.ff[1]})),'val',[3]]])d.append(chart(...a,hmap));}
 // NYSE Group 2026–2028 holiday and early closing calendar (Eastern time).
 const closedDays=new Set([
 '2026-01-01','2026-01-19','2026-02-16','2026-04-03','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-11-26','2026-12-25',
 '2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24',
 '2028-01-17','2028-02-21','2028-04-14','2028-05-29','2028-06-19','2028-07-04','2028-09-04','2028-11-23','2028-12-25']);
 const shortDays=new Set(['2026-11-27','2026-12-30','2027-11-26','2028-07-03','2028-11-24']);
 function expected(now=new Date()){const x=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));const d=new Date(x.year+'-'+x.month+'-'+x.day+'T12:00:00Z');if(+x.hour*60+(+x.minute)<(shortDays.has(d.toISOString().slice(0,10))?795:975))d.setUTCDate(d.getUTCDate()-1);while([0,6].includes(d.getUTCDay())||closedDays.has(d.toISOString().slice(0,10)))d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);}
 let previousBody,previousCutoff,drawn;
 async function refresh(){if(refreshing)return;refreshing=true;$('refresh').disabled=true;ready=false;text('fresh','市場データを確認中');render();let timer;
 try{cutoff=expected();const c=new AbortController();timer=setTimeout(()=>c.abort(),15000);const get=async u=>{const url=new URL(u,location.href);url.searchParams.set('v',Date.now());const res=await fetch(url,{cache:'no-store',credentials:'omit',signal:c.signal});if(!res.ok)throw Error('HTTP');const body=await res.text();
 if(c.signal.aborted)throw Error('cancelled');
 const reuse=model&&previousCutoff===cutoff&&body===previousBody;
 const j=reuse?null:JSON.parse(body);
 let mdl=model;
 if(!reuse){const m=j.market||j;const obj={BOND:Array.isArray(m.BOND)?m.BOND:[]};for(const k of ['SPX','NDX','QLD','DFF']){if(!Array.isArray(m[k]))throw Error(k);obj[k]=m[k].filter(x=>x[0]<=cutoff);}mdl=calculate(obj);}
 const z=mdl.h.at(-1),q=mdl.ql.at(-1);if(!z||!q)throw Error('missing data');const age=(Date.parse(z.d)-Date.parse(z.ff?.[0]||''))/86400000;return {body,mdl,z,ok:z.d===cutoff&&z.nd?.d===z.d&&q.d===z.d&&Number.isFinite(q.dev)&&z.position!==null&&age>=0&&age<=5};};
 const candidates=[];
 let wake;
 const delay=new Promise(resolve=>{wake=resolve});
 const hedge=setTimeout(wake,500);
 async function attempt(url){
  const result=await get(url);
  if(result.ok)return result;
  candidates.push(result);
  throw Error('date mismatch');
 }
 const primary=attempt('market.json').catch(err=>{wake();throw err});
 const backup=delay.then(()=>attempt('https://raw.githubusercontent.com/smsmsm-eng/rt3-monitor/main/market.json'));
 let best;
 try{best=await Promise.any([primary,backup]);}
 catch{
  best=candidates.sort((a,b)=>b.z.d.localeCompare(a.z.d))[0];
  if(!best)throw Error('no data');
 }finally{clearTimeout(hedge);c.abort();}
 model=best.mdl;latest=best.z;ready=best.ok;
 previousBody=best.body;previousCutoff=cutoff;
 if(gainDay!==latest.d)$('gain').value='?';text('fresh','米国終値 '+latest.d+' ／ DFF観測日 '+(latest.ff?.[0]||'不明')+(ready?' ／ 直近取引日と一致':' ／ 直近取引日 '+cutoff+' の指標未確認（注文保留）'));if(drawn!==model){draw();drawn=model;}}catch{text('fresh','市場データを取得できません。注文保留。');}finally{clearTimeout(timer);refreshing=false;$('refresh').disabled=false;render();}}

 restore();
 for(const k of ids)$(k).addEventListener('input',()=>{if(k==='phase'){if(phaseLocked&&$('phase').value!=='late')$('phase').value='late';if($('phase').value==='late')phaseLocked=true;}if(k==='gain')gainDay=latest?.d||'';save();render();});
 $('save').onchange=()=>{if($('save').checked)save();else{try{localStorage.removeItem(key);localStorage.removeItem(oldKey)}catch{}text('saved','端末保存オフ。保存情報を消去。');}};
 $('forget').onclick=()=>{if(!confirm('旧画面を含む端末保存データと入力を消去しますか？'))return;try{localStorage.removeItem(key);localStorage.removeItem(oldKey)}catch{}for(const k of ids){if(checks.includes(k))$(k).checked=false;else $(k).value=$(k).tagName==='SELECT'?'?':(['profit','bondCash'].includes(k)?'0':'');}phaseLocked=false;gainDay='';$('save').checked=false;text('migration','');text('saved','保存データ消去');render();};
 $('period').onchange=()=>{save();draw();};$('refresh').onclick=refresh;document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});refresh();
 if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
boot();
