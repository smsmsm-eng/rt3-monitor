function rows(raw,n,vol=false){let a=Array.isArray(raw)?raw:[];a=[...new Map(a.filter(x=>Array.isArray(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x[0])&&Number.isFinite(+x[1])&&+x[1]>0).map(x=>[x[0],+x[1]])).entries()].sort((a,b)=>a[0].localeCompare(b[0]));let out=[],sum=0,ret=[];for(let i=0;i<a.length;i++){let [d,p]=a[i];sum+=p;if(i>=n)sum-=a[i-n][1];if(i>0)ret.push(Math.log(p/a[i-1][1]));if(ret.length>15)ret.shift();let v=null;if(vol&&ret.length===15){let mean=ret.reduce((s,x)=>s+x,0)/15;v=Math.sqrt(ret.reduce((s,x)=>s+(x-mean)**2,0)/14*252)*100}let m=i>=n-1?sum/n:null;out.push({d,p,m,dev:m?(p/m-1)*100:null,v})}return out}

function stepState(st,s,n,ff){
 const ds=s.dev<=-5?true:s.dev>=2.5?false:st.ds;
 const count=ds===true?st.count+1:0;
 let {off,vol,em}=st;
 if(s.dev>=2.5)off=false;else if(count>=10&&Number.isFinite(ff)&&ff>3)off=true;
 if(n&&Number.isFinite(n.v)&&Number.isFinite(n.dev)){
  if(n.v>60)em=true;else if(n.v<55)em=false;
  if(n.v<25||n.dev>=2.5)vol=false;else if(n.dev< -2.5&&n.v>30)vol=true;
 }
 return {ds,count,off,vol,em};
}
function calculate(m){
 const sp=rows(m.SPX,200),nd=rows(m.NDX,200,true),ql=rows(m.QLD,50),nm=new Map(nd.map(x=>[x.d,x]));
 const ff=(m.DFF||[]).filter(x=>Array.isArray(x)&&x[1]!==null&&x[1]!==''&&Number.isFinite(+x[1])).sort((a,b)=>a[0].localeCompare(b[0]));
 let j=0,f=null,st={ds:null,count:0,off:false,vol:false,em:false},h=[];
 for(const s of sp){while(j<ff.length&&ff[j][0]<s.d)f=ff[j++];if(s.dev===null)continue;const n=nm.get(s.d);st=stepState(st,s,n,f?+f[1]:NaN);const valid=!!n&&Number.isFinite(n.v)&&Number.isFinite(n.dev)&&f!==null&&st.ds!==null;h.push({...s,...st,nd:n,ff:f,position:valid?(st.off||st.vol||st.em?0:1):null});}
 let armed=true;for(const q of ql){q.trigger=false;if(q.dev===null)continue;if(armed&&q.dev>=10){q.trigger=true;armed=false;}else if(q.dev<10)armed=true;}
 return {sp,nd,ql,h};
}
function phaseTarget(p){return p==='form'?1:p==='late'?.8:null;}
function amountPlan(a,z,q,houseShort=0){
 const p={...a},lines=[],tax={sum:0,unknown:false},T=phaseTarget(a.phase);
 const say=(name,amount=null,detail='')=>lines.push({name,amount,detail});
 const result=(status,project=true)=>({status,lines,tax,project:project?p:null});
 const hold=(status,detail)=>{say(status,null,detail);return result(status,false)};
 const cashTotal=()=>p.aLev+p.aBond+p.aCash+p.aRetCash+p.aWait;
 const rate=(id,cost)=>p[id]>0&&Number.isFinite(p[cost])?Math.max(0,1-p[cost]/p[id])*.20315:0;
 function sale(id,cost,x,to,label){x=Math.min(p[id],Math.max(0,x));if(x<=1e-8)return;const base=p[id],known=Number.isFinite(p[cost]),t=x*rate(id,cost);tax.sum+=t;tax.unknown||=!known;p[id]-=x;p[to]+=x-t;if(known)p[cost]*=1-x/base;say(label,x,known?'概算税額 '+t.toFixed(2)+'万円。受取額を確認。':'取得原価不明・税引前概算。受取額を確認。');}
 function move(from,to,x,label){x=Math.min(p[from],Math.max(0,x));if(x<=1e-8)return;p[from]-=x;p[to]+=x;say(label,x);}
 if(!z||![0,1].includes(z.position)||T===null)return hold('判定保留','市場データ・運用段階を確認。');
 if(['aLev','aSP','aBond','aCash','aRetCash','aWait','aReserve','aUnassigned','aNisaCash'].some(k=>!Number.isFinite(a[k])||a[k]<0))return hold('残高確認','未入力と保有なし（0）を区別して全項目を入力。');
 if(a.heldLev==='pending'||a.heldBond==='pending')return hold('受渡待ち','重複注文せず実残高確定後に再計算。');
 if(a.aSP>0||a.aLev>0&&a.aProduct!=='late'||a.aBond>0&&a.heldBond!=='bond')return hold('旧戦略からの移行確認','旧トリナス・旧特定S&P500・旧債券を自動転換しない。新商品の実残高と取得原価・受渡を確認。');
 if(!['0','1','recovering'].includes(a.heldLev)||a.heldLev==='0'&&a.aLev>0)return hold('保有状態確認','通常保有か全額退避済か、評価額との整合を確認。');
 if(z.position===0&&a.aLev>0){sale('aLev','aCostL',p.aLev,'aCash','レバナス全額売却');return result('全額退避：株式売却の受渡後に債券購入');}
 if(houseShort>0)return hold('住宅資金の確保優先','不足 '+houseShort.toFixed(2)+'万円。必要額を確保し実残高を更新。');
 if(a.phase==='form'&&(a.aAge>=40||a.aNetTotal>=15000))return hold('保全期への不可逆移行','運用段階を保全期に変更し一度限りの配分調整を確認。');
 if(!['yes','no'].includes(a.aFirst))return hold('初回投資状態確認','新戦略で初回投資を実行したか選択。');
 if(a.aFirst==='yes'&&a.aLev>0)return hold('初回状態不一致','既にレバナスを保有中。初回状態を確認。');
 if(a.aFirst==='yes'){if(!Number.isFinite(a.aEntry)||a.aEntry>a.aUnassigned)return hold('初回資金確認','未配分現金から使用する額を入力。使わない場合0。');move('aUnassigned','aCash',a.aEntry,'初回に指定した運用資金を合流');}
 if(z.position===0){move('aCash','aBond',p.aCash,'売却代金・初期待機資金：為替ヘッジ付き7〜10年米国債購入');if(p.aRetCash>0)say('退避中の新規積立は円現金のまま',p.aRetCash,'債券購入・株式購入に使わない。');return result('全額退避継続・株式購入なし');}
 if(a.phase==='late'&&!['yes','done'].includes(a.aMonthly))return hold('保全期移行確認','移行調整の未実施／実施済を確認。');
 if(a.phase==='late'&&a.aMonthly==='yes'&&p.aLev>T*cashTotal()+1e-8){
  const x=(p.aLev-T*cashTotal())/(1-T*rate('aLev','aCostL'));
  sale('aLev','aCostL',x,'aCash','保全期移行：80%超過分の売却');return result('一方向の移行調整・受渡後に残額を債券へ');
 }
 if(a.aFirst==='yes'||['0','recovering'].includes(a.heldLev)){
  const first=a.aFirst==='yes',R=first?.3:T,need=Math.max(0,R*cashTotal()-p.aLev);
  const free=p.aRetCash+p.aCash;
  if(!first&&need>free+1e-8&&free>1e-8){
   move('aRetCash','aLev',Math.min(need,p.aRetCash),'復帰：退避中積立の円現金から先にレバナス購入');
   move('aCash','aLev',Math.min(p.aCash,Math.max(0,need-(p.aLev-a.aLev))),'復帰：その他運用待機現金から購入');
   return result('円現金分を先に復帰。注文・受渡後に実残高を入力し「復帰途中」を選択。不足分のみ債券売却で補う。');
  }
  if(need>free+1e-8&&p.aBond>0){
   const r=rate('aBond','aCostB'),x=Math.min(p.aBond,(need-free)/(1-r+R*r));
   sale('aBond','aCostB',x,'aCash','初回／復帰準備：不足分の債券売却');return result('債券売却の受渡後、実受取額で再計算。復帰途中なら状態を維持。');
  }
  move('aRetCash','aLev',need,first?'初回：退避中積立現金からレバナス購入':'復帰：退避中積立現金からレバナス購入');
  move('aCash','aLev',Math.max(0,need-(p.aLev-a.aLev)),first?'初回30%までレバナス購入':'復帰：目標までレバナス購入');
  move('aCash','aBond',p.aCash,'残額をヘッジ付き7〜10年米国債へ');
  move('aRetCash','aBond',p.aRetCash,'復帰後の非株式目標分を債券へ');
  return result('約定・受渡後に初回状態・退避状態・実残高を更新');
 }
 if(a.phase==='late'&&a.aMonthly==='yes'){move('aCash','aBond',p.aCash,'移行調整残額を債券へ');move('aRetCash','aBond',p.aRetCash,'退避解除後の非株式残額を債券へ');return result('80%以下を確認し移行調整済に変更。既存債券を売って増額しない');}
 if(q?.trigger&&p.aLev>0&&a.aGain!=='no'){
  if(a.aGain!=='yes')return hold('利確条件確認','含み益あり・当日未実施の場合のみ50%利確。');
  if(Number.isFinite(a.aCostL)&&a.aCostL>=p.aLev)return hold('含み益条件不一致','評価額・取得原価を確認。');
  sale('aLev','aCostL',p.aLev*.5,'aWait','レバナス50%利確');return result('約定後に利確実施済みへ変更');
 }
 if(Number.isFinite(q?.dev)&&q.dev<=-4&&p.aWait>0){move('aWait','aLev',Math.min(p.aWait,Math.max(0,T*cashTotal()-p.aLev)),'押し目：利確待機現金から買付');return result('目標配分を上限。前回利確価格との比較なし');}
 move('aCash','aBond',p.aCash,'運用待機現金を債券へ');move('aRetCash','aBond',p.aRetCash,'退避解除後の非株式残額を債券へ');return result('通常保有・既存債券からの増額なし');
}
function monthlyAmounts(a,z,C){
 const T=phaseTarget(a.phase);
 if(!z||![0,1].includes(z.position)||T===null||!Number.isFinite(C)||C<0)return null;
 if(['aLev','aSP','aBond','aCash','aRetCash','aWait','aUnassigned','aReserve','aNisaCash'].some(k=>!Number.isFinite(a[k])||a[k]<0))return null;
 if(a.heldLev!==String(z.position)||a.heldBond==='pending'||a.aSP>0||a.aLev>0&&a.aProduct!=='late'||a.aBond>0&&a.heldBond!=='bond'||a.phase==='form'&&(a.aAge>=40||a.aNetTotal>=15000)||a.phase==='late'&&a.aMonthly!=='done')return null;
 if(z.position===0)return {lev:0,bond:0,cash:C};
 if(a.aFirst!=='no')return null;
 const total=a.aLev+a.aBond+a.aCash+a.aRetCash+a.aWait,lev=Math.min(C,Math.max(0,T*(total+C)-a.aLev));return {lev,bond:C-lev,cash:0};
}
function validateRows(arr){
 if(!Array.isArray(arr)||arr.length>120||arr.some(r=>!Array.isArray(r)||r.length!==4||typeof r[0]!=='string'||!/^20\d\d-(0[1-9]|1[0-2])$/.test(r[0])||r.slice(1).some(v=>!Number.isFinite(v)||v<0))||new Set(arr.map(r=>r[0])).size!==arr.length)throw Error('CSV');
 return arr.map(r=>[...r]).sort((a,b)=>a[0].localeCompare(b[0]));
}
function parsePlanCSV(csv){
 let l=csv.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(l[0]?.trim()==='month,income,tsumitate,growth')l.shift();
 const rows=l.filter(x=>x.trim()).map(x=>x.split(',').map((v,i)=>i===0?v.trim():v.trim()===''?NaN:Number(v)));
 if(!rows.length)throw Error('empty plan');
 return validateRows(rows);
}
function subtractMonths(day,months){
 const d=new Date(day+'T12:00:00Z'),n=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-months);
 const end=new Date(d);end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0);d.setUTCDate(Math.min(n,end.getUTCDate()));return d.toISOString().slice(0,10);
}
// v5 browser monitor
function boot(){
 const $=id=>document.getElementById(id),key='rt3.monitor.input.v11',money=x=>Number.isFinite(x)?x.toLocaleString('ja-JP',{maximumFractionDigits:2})+'万円':'未入力',pct=x=>Number.isFinite(x)?(x>=0?'+':'')+x.toFixed(2)+'%':'不明';
 const text=(id,v)=>$(id).textContent=v;const values=['aLev','aSP','aBond','aCash','aRetCash','aWait','aReserve','aUnassigned','aNisaCash'];const labels=['レバナス（または移行前レバ商品）','旧特定S&P500（移行確認用）','7〜10年ヘッジ付き米国債','債券購入予定・売却受取現金','退避中の積立円現金（復帰専用）','利確待機現金','住宅確保現金（運用外）','未配分証券口座現金','NISA購入予約現金（運用外）'];const colors=['#4d83bf','#287d6e','#98723a','#64748b','#38827e','#9868aa','#53647c','#85929e','#9b8248'];
 const opts=[['?','未確認']];
 function field(id,label,options=null,type='number'){const l=document.createElement('label'),s=document.createElement('span');s.textContent=label;l.append(s);const e=document.createElement(options?'select':'input');e.id=id;e.autocomplete='off';if(options){for(const [v,t] of options){const o=document.createElement('option');o.value=v;o.textContent=t;e.append(o)}}else{e.type=type;if(type==='number'){e.min=0;e.step='any';e.inputMode='decimal';e.placeholder='未入力';}}l.append(e);return l;}
 function add(parent,...args){$(parent).append(field(...args));}
 values.forEach((v,i)=>add('assetFields',v,labels[i]+'（万円）'));
 add('assetFields','phase','運用段階',[...opts,['form','形成期'],['late','保全期（不可逆）']]);
 add('assetFields','heldLev','レバナス実保有状態',[...opts,['1','通常保有・未投資'],['0','全額退避済'],['recovering','復帰途中（現金購入済・債券分未完了）'],['pending','注文・受渡待ち']]);
 add('assetFields','heldBond','債券実保有状態',[...opts,['bond','7〜10年ヘッジ付き米国債'],['cash','円現金'],['none','債券なし'],['pending','注文・受渡待ち']]);
 add('assetFields','aProduct','現在のレバ商品',[...opts,['late','レバナス2倍'],['form','旧トリナス3倍']]);
 add('assetFields','aFirst','新戦略の初回投資',[...opts,['yes','未実行'],['no','実行済']]);
 add('assetFields','aEntry','初回に使う未配分現金（万円、使わない場合0）');
 add('assetFields','aMonthly','保全期移行調整（保全期のみ）',[...opts,['yes','未実施'],['done','実施済']]);
 add('assetFields','aGain','本日の利確確認（発火時のみ）',[...opts,['yes','含み益あり・未実施'],['no','含み益なし／実施済']]);
 for(const [k,n] of [['L','レバナス'],['S','旧S&P500'],['B','債券ETF']]){add('basisFields','aAvg'+k,n+' 平均取得価額（円）');add('basisFields','aQty'+k,n+' 口数');add('basisFields','aCost'+k,n+' 取得原価直接入力（万円）');}
 for(const [id,l] of [['aNisa','NISA評価額'],['aOther','その他金融資産'],['aPension','iDeCo評価額'],['aPensionEq','iDeCo株式曝露相当額'],['aNetTotal','確認済み税引後総資産'],['aHouseNeed','住宅支払い必要額'],['aAge','年齢']])add('otherFields',id,l+(id==='aAge'?'（歳）':'（万円）'));
 add('otherFields','aHouseDate','住宅支払予定日',null,'date');
 add('monthFields','mMonth','対象月',null,'month');add('monthFields','mIncome','月間投資可能額（NISA込み・万円）');add('monthFields','mTsumPaid','つみたてNISA買付済額（万円）');add('monthFields','mCarry','繰越（未配分現金の一部・万円）');add('monthFields','mStatus','資金振分',[...opts,['open','未実施'],['done','実施済']]);add('monthFields','mGrowth','成長枠購入',[...opts,['open','未購入'],['done','購入済']]);
 const allIds=[...values,'phase','heldLev','heldBond','aProduct','aFirst','aEntry','aMonthly','aGain','aAvgL','aAvgS','aAvgB','aQtyL','aQtyS','aQtyB','aCostL','aCostS','aCostB','aNisa','aOther','aPension','aPensionEq','aNetTotal','aHouseNeed','aAge','aHouseDate'];const monthIds=['mIncome','mTsumPaid','mCarry','mStatus','mGrowth'];let planRows=[],monthlyRecords={},activeMonth='',model=null,ready=false,latest=null,cutoff='',phaseLocked=false,gainDay='',storedExtra={},refreshing=false;
 function num(id){const s=$(id).value.trim();return s!==''&&Number.isFinite(+s)&&+s>=0?+s:null}
 function amounts(){const a={};for(const k of allIds)a[k]=$(k).tagName==='SELECT'||$(k).type==='date'?$(k).value:num(k);for(const [k,d] of [['L',10000],['S',10000],['B',1]]){if(a['aAvg'+k]!==null&&a['aQty'+k]!==null)a['aCost'+k]=a['aAvg'+k]*a['aQty'+k]/d/10000;}if(gainDay!==latest?.d)a.aGain='?';return a;}
 function japanMonth(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'}).slice(0,7)}
 function loadMonth(m){activeMonth=m;$('mMonth').value=m;const r=monthlyRecords[m]||{},p=planRows.find(x=>x[0]===m);for(const k of monthIds)$(k).value=r[k]??(k==='mIncome'?String(p?.[1]??''):k==='mStatus'||k==='mGrowth'?'?':'0');}
 function storeMonth(){if(activeMonth)monthlyRecords[activeMonth]=Object.fromEntries(monthIds.map(k=>[k,$(k).value]));}

 function save(){if(!$('save').checked)return;try{storeMonth();const v={...storedExtra,...Object.fromEntries(allIds.map(k=>[k,$(k).value]))};localStorage.setItem(key,JSON.stringify({version:1,ruleVersion:5,values:v,localPlanRows:planRows,monthlyRecords,phaseLocked,gainDay,savedAt:new Date().toISOString(),period:$('period').value,range:{from:$('from').value,to:$('to').value}}));text('saved','端末内保存オン。残高は自動時価更新されません。');}catch{text('saved','端末内保存に失敗。');}}
 function restore(){try{const raw=localStorage.getItem(key);if(!raw)return;const d=JSON.parse(raw);if(!d.values)return;storedExtra={...d.values};for(const k of allIds)if(typeof d.values[k]==='string')$(k).value=d.values[k];try{planRows=validateRows(d.localPlanRows||[]);}catch{planRows=[];text('migration','積立計画の形式が不一致。元のCSVを再読込してください。');}monthlyRecords=d.monthlyRecords||{};phaseLocked=d.phaseLocked===true||$('phase').value==='late';if(d.ruleVersion!==5){for(const k of ['heldLev','heldBond','aFirst','aMonthly','aGain'])$(k).value='?';$('aEntry').value='';text('migration','旧版の残高・積立計画は保持しました。旧商品・取得原価・初回・退避状態は新戦略として再確認してください。');}else gainDay=d.gainDay||'';if(!Object.prototype.hasOwnProperty.call(d.values,'aRetCash')){$('aRetCash').value='0';text('migration','保存残高は維持。退避中の積立円現金欄を追加しました。旧運用待機現金に積立分が含まれていれば、重複しないよう手動で振り分けてください。');}if(d.period)$('period').value=d.period;if(d.range){$('from').value=d.range.from||'';$('to').value=d.range.to||'';}$('save').checked=true;text('saved','保存済み入力を復元。実残高を確認してください。');}catch{text('migration','旧保存情報を復元できませんでした。手入力してください。');}}
 function row(parent,name,value,detail=''){const d=document.createElement('div');d.className='row';const l=document.createElement('span');l.textContent=name;d.append(l);if(value!==null){const b=document.createElement('strong');b.textContent=value;d.append(b)}parent.append(d);if(detail){const p=document.createElement('p');p.className='muted';p.textContent=detail;parent.append(p)}}
 function bar(parent,parts){const t=parts.reduce((s,x)=>s+(x[1]||0),0);if(!t)return;const b=document.createElement('div');b.className='bar';for(const [name,v,c] of parts)if(v>0){const s=document.createElement('span');s.style.width=100*v/t+'%';s.style.background=c;s.title=name;s.textContent=v/t>=.1?(100*v/t).toFixed(0)+'%':'';b.append(s)}parent.append(b);}
 function displayAlloc(parent,a){parent.replaceChildren();const ps=values.map((k,i)=>[labels[i],a[k],colors[i]]);bar(parent,ps);for(const [n,v] of ps)row(parent,n,money(v));const total=a.aLev+a.aSP+a.aBond+a.aCash+a.aRetCash+a.aWait;if(values.every(k=>a[k]!==null)&&total>0){row(parent,'特定レバナス等比率',(100*a.aLev/total).toFixed(1)+'%');if(!a.aLev||['late','form'].includes(a.aProduct))row(parent,'特定実効レバ（概算）',(((a.aProduct==='form'?3:2)*a.aLev+a.aSP)/total).toFixed(2)+'倍');}}
 function houseShort(a){if(!a.aHouseDate||a.aHouseNeed===null||a.aReserve===null)return 0;const due=subtractMonths(a.aHouseDate,6);return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})>=due?Math.max(0,a.aHouseNeed-a.aReserve):0;}
 function renderMonthly(a){const d=$('monthResult');d.replaceChildren();text('planStatus',planRows.length?'積立計画 '+planRows.length+'か月分':'積立計画未設定');const p=planRows.find(x=>x[0]===activeMonth);if(!p){row(d,'積立計画を読み込んでください',null);return;}
 const [,reference,tsum,growth]=p;row(d,activeMonth+' 予定入金',money(reference));row(d,'つみたてNISA予定',money(tsum));row(d,'成長枠予定（予約現金から）',money(growth));
 if(growth>0&&$('mGrowth').value==='open'){if(a.aNisaCash===null)row(d,'予約現金を確認',null);else row(d,'成長枠S&P500購入概算',money(Math.min(growth,a.aNisaCash)),a.aNisaCash<growth?'予約資金不足。特定口座から自動売却しない。':'購入済み記録を確認。');}
 if($('mStatus').value!=='open'){row(d,'振分状態を確認／実施済なら重複購入なし',null);return;}const inc=num('mIncome'),paid=num('mTsumPaid'),carry=num('mCarry');if(inc===null||paid===null||carry===null||paid>inc||paid>tsum||a.aUnassigned===null||carry>a.aUnassigned){row(d,'月間入金・購入済額・繰越を確認',null);return;}
 const buy=Math.min(inc-paid,tsum-paid),C=inc-paid-buy+carry;row(d,'つみたてNISA S&P500 残額',money(buy));row(d,'特定口座振分対象（繰越込み）',money(C));
 const r=ready&&activeMonth===japanMonth()&&!houseShort(a)?monthlyAmounts(a,latest,C):null;if(!r){row(d,'特定口座の注文は保留',null,'最新市場、対象月、保有・移行・受渡状態を確認。');return;}row(d,'レバナス新規積立',money(r.lev));row(d,'ヘッジ付き7〜10年米国債',money(r.bond));if(r.cash>0)row(d,'退避中の新規積立：円現金待機',money(r.cash),'入金後は退避中の積立円現金欄に記録。復帰までは債券を購入しない。');}
 function render(){const a=amounts();displayAlloc($('actual'),a);const ideal=$('ideal');ideal.replaceChildren();for(const [label,p] of [['初回',30],['形成期目標',100],['保全期目標',80]]){row(ideal,label,p+'% / '+(100-p)+'%');bar(ideal,[['レバナス',p,colors[0]],['債券',100-p,colors[2]]]);}
 const tiles=$('tiles');tiles.replaceChildren();const z=latest,q=model?.ql.at(-1);if(z){for(const [n,v,note] of [['SPX 200DMA',pct(z.dev),'SELL '+z.count+'営業日'],['FF金利',Number.isFinite(+z.ff?.[1])?(+z.ff[1]).toFixed(2)+'%':'不明','3%超が通常退避条件'],['NDX 200DMA',pct(z.nd?.dev),'−2.5 / ＋2.5'],['NDX 15日ボラ',Number.isFinite(z.nd?.v)?z.nd.v.toFixed(2)+'%':'不明','30/25・60/55'],['QLD 50DMA',pct(q?.dev),q?.trigger?'新規利確':'＋10 / −4']]){const t=document.createElement('div');t.className='tile';const k=document.createElement('small');k.textContent=n;const v1=document.createElement('div');v1.className='num';v1.textContent=v;const s=document.createElement('small');s.textContent=note;t.append(k,v1,s);tiles.append(t);}text('reason',(z.position===null?'市場状態不明：':ready?'市場判定：':'参考（注文不可）：')+([z.off?'通常DMA退避':null,z.vol?'ボラ全額退避':null,z.em?'緊急全額退避':null].filter(Boolean).join('・')||(z.position===1?'通常保有':'確認中')));}
 const d=$('orders'),project=$('project');d.replaceChildren();project.replaceChildren();
 if(!ready){text('status','判定保留・最新市場データを確認');text('project','最新データ取得・日付整合まで売買金額は表示しません。');}else{const r=amountPlan(a,z,q,houseShort(a));text('status',r.status);if(!r.lines.length)row(d,'売買なし／状態確認',null);for(const x of r.lines)row(d,x.name,x.amount===null?null:money(x.amount),x.detail);if(r.project){displayAlloc(project,r.project);row(project,'概算税額',money(r.tax.sum)+(r.tax.unknown?'＋不明分':''));}else text('project','入力・条件の確認後に表示。');}renderMonthly(a);}
 const state=z=>!z||z.position===null?'':z.off?'dma':z.em?'em':z.vol?'vol':z.count?'warn':'';
 const style={dma:['#ed6169','DMA全額退避'],em:['#b18af4','緊急全額退避'],vol:['#f39a45','ボラ全額退避'],warn:['#e9c84f','SELL継続']};
 function chart(title,data,k,refs,hmap){const div=document.createElement('div');div.className='chart';const h=document.createElement('h3');h.textContent=title;div.append(h);let a=data.filter(x=>Number.isFinite(x[k]));const period=$('period').value;if(period==='custom')a=a.filter(x=>(!$('from').value||x.d>=$('from').value)&&(!$('to').value||x.d<=$('to').value));else if(period!=='all')a=a.slice(-Number(period||63));if(!a.length){div.append('指定期間のデータなし');return div;}
 const end=a.at(-1),v=document.createElement('div');v.className='num';v.textContent=pct(end[k])+'　'+end.d;div.append(v);const read=document.createElement('p');read.className='readout muted';read.textContent='左右になぞって日付・値を確認';div.append(read);
 const W=360,H=190,L=40,R=350,T=12,B=158,all=[...a.map(x=>x[k]),...refs],min=Math.min(...all),max=Math.max(...all),pad=Math.max(.5,(max-min)*.1),lo=min-pad,hi=max+pad,x=i=>L+(R-L)*i/Math.max(1,a.length-1),y=v=>T+(hi-v)/(hi-lo)*(B-T);
 let s='<svg viewBox="0 0 360 190" role="img" aria-label="指標推移">';
 for(let i=0;i<5;i++){const val=lo+(hi-lo)*i/4;s+='<line x1="'+L+'" x2="'+R+'" y1="'+y(val)+'" y2="'+y(val)+'" stroke="#53677a" opacity=".4"/><text x="36" y="'+(y(val)+3)+'" fill="#a9bed0" font-size="10" text-anchor="end">'+val.toFixed(1)+'</text>';}
 let runs=[];for(let i=0;i<a.length;i++){const z=hmap.get(a[i].d),st=state(z);if(!st)continue;const l=i?(x(i-1)+x(i))/2:L,r=i<a.length-1?(x(i)+x(i+1))/2:R,p=runs.at(-1);if(p&&p.st===st&&Math.abs(p.r-l)<.01)p.r=r;else runs.push({st,l,r});}for(const r of runs)s+='<rect x="'+r.l+'" y="'+T+'" width="'+Math.max(.3,r.r-r.l)+'" height="'+(B-T)+'" fill="'+style[r.st][0]+'" opacity=".22"/>';
 for(const ref of refs)s+='<line x1="'+L+'" x2="'+R+'" y1="'+y(ref)+'" y2="'+y(ref)+'" stroke="#e8bd78" stroke-dasharray="4 4"/>';
 const stride=Math.max(1,Math.floor(a.length/1000)),indices=[];for(let i=0;i<a.length;i+=stride)indices.push(i);if(indices.at(-1)!==a.length-1)indices.push(a.length-1);s+='<polyline points="'+indices.map(i=>x(i).toFixed(2)+','+y(a[i][k]).toFixed(2)).join(' ')+'" fill="none" stroke="#83baff" stroke-width="2"/>';
 for(let i=1;i<a.length;i++){const z=hmap.get(a[i].d),prev=hmap.get(a[i-1].d);if(z?.position===0&&prev?.position===1){const c=style[state(z)]?.[0]||'#ed6169';s+='<path d="M '+(x(i)-3)+' '+T+' L '+(x(i)+3)+' '+T+' L '+x(i)+' '+(T+6)+' Z" fill="'+c+'" />';}}
 s+='<text x="'+L+'" y="176" fill="#a9bed0" font-size="10">'+a[0].d+'</text><text x="'+R+'" y="176" fill="#a9bed0" font-size="10" text-anchor="end">'+end.d+'</text><line id="cursor" x1="0" x2="0" y1="'+T+'" y2="'+B+'" stroke="white" opacity="0"/></svg>';const host=document.createElement('div');host.innerHTML=s;div.append(host);const svg=host.querySelector('svg'),cursor=host.querySelector('#cursor');function inspect(e){const r=svg.getBoundingClientRect();if(!r.width)return;const i=Math.max(0,Math.min(a.length-1,Math.round(((e.clientX-r.left)/r.width*W-L)/(R-L)*(a.length-1))));cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));cursor.setAttribute('opacity',.8);read.textContent=a[i].d+'　'+pct(a[i][k]);}svg.addEventListener('pointerdown',inspect);svg.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)inspect(e)});const leg=document.createElement('div');leg.className='legend';for(const [c,n] of Object.values(style)){const l=document.createElement('span'),i=document.createElement('i');i.style.background=c;l.append(i,n);leg.append(l)}const reftext=document.createElement('small');reftext.textContent='閾値：'+refs.join(' / ')+'%　▼退避成立';div.append(leg,reftext);return div;}
 function draw(){const d=$('charts');d.replaceChildren();if(!model)return;const hmap=new Map(model.h.map(z=>[z.d,z]));for(const a of [['SPX 200DMA乖離率',model.sp,'dev',[-5,2.5]],['NDX 15日実現ボラ',model.nd,'v',[25,30,55,60]],['NDX 200DMA乖離率',model.nd,'dev',[-2.5,2.5]],['QLD 50DMA乖離率',model.ql,'dev',[-4,10]],['FF実効金利',model.h.filter(z=>z.ff).map(z=>({d:z.d,val:+z.ff[1]})),'val',[3]]])d.append(chart(...a,hmap));}
 function expected(){const x=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]));const d=new Date(x.year+'-'+x.month+'-'+x.day+'T12:00:00Z');if(+x.hour*60+(+x.minute)<975)d.setUTCDate(d.getUTCDate()-1);while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);}
 async function refresh(){if(refreshing)return;refreshing=true;$('refresh').disabled=true;ready=false;text('fresh','市場データを確認中');render();let timer;
 try{cutoff=expected();const c=new AbortController();timer=setTimeout(()=>c.abort(),15000);const get=async u=>{const url=new URL(u,location.href);url.searchParams.set('v',Date.now());const res=await fetch(url,{cache:'no-store',credentials:'omit',signal:c.signal});if(!res.ok)throw Error('HTTP');const j=await res.json(),m=j.market||j;const obj={};for(const k of ['SPX','NDX','QLD','DFF']){if(!Array.isArray(m[k]))throw Error(k);obj[k]=m[k].filter(x=>x[0]<=cutoff);}const mdl=calculate(obj),z=mdl.h.at(-1),q=mdl.ql.at(-1);if(!z||!q)throw Error('missing data');const age=(Date.parse(z.d)-Date.parse(z.ff?.[0]||''))/86400000;return {mdl,z,ok:z.d===cutoff&&z.nd?.d===z.d&&q.d===z.d&&Number.isFinite(q.dev)&&z.position!==null&&age>=0&&age<=5};};const results=(await Promise.allSettled([get('https://raw.githubusercontent.com/smsmsm-eng/rt3-monitor/main/market.json'),get('market.json')])).filter(r=>r.status==='fulfilled').map(r=>r.value).sort((a,b)=>b.z.d.localeCompare(a.z.d)||Number(b.ok)-Number(a.ok));if(!results.length)throw Error('no data');model=results[0].mdl;latest=results[0].z;ready=results[0].ok;if(gainDay!==latest.d)$('aGain').value='?';text('fresh','米国終値 '+latest.d+' ／ DFF観測日 '+(latest.ff?.[0]||'不明')+(ready?' ／ 日付整合':' ／ 最新平日候補 '+cutoff+' と不一致等（休場日含む・注文保留）'));draw();}catch{text('fresh','市場データを取得できません。注文保留。');}finally{clearTimeout(timer);refreshing=false;$('refresh').disabled=false;render();}}
 restore();loadMonth(japanMonth()<'2027-01'?'2027-01':japanMonth());
 for(const k of allIds)$(k).addEventListener('input',()=>{if(k==='phase'){if(phaseLocked&&$('phase').value!=='late')$('phase').value='late';if($('phase').value==='late')phaseLocked=true;}if(k==='aGain')gainDay=latest?.d||'';save();render();});
 for(const k of monthIds)$(k).addEventListener('input',()=>{storeMonth();save();render();});$('mMonth').onchange=()=>{storeMonth();loadMonth($('mMonth').value||japanMonth());save();render();};
 $('planFile').onchange=async e=>{try{const f=e.target.files[0];if(!f||f.size>32768)throw Error('file');planRows=parsePlanCSV(await f.text());loadMonth(activeMonth);save();render();}catch{text('planStatus','CSV形式を確認してください。');}finally{e.target.value='';}};
 $('save').onchange=()=>{if($('save').checked)save();else{try{localStorage.removeItem(key)}catch{}text('saved','端末保存オフ。保存済みデータを消去。');}};
 $('zero').onclick=()=>{for(const k of values)if(k!=='aNisaCash'&&$(k).value==='')$(k).value='0';save();render();};
 $('forget').onclick=()=>{if(!confirm('端末保存・入力・積立計画を消去しますか？'))return;try{localStorage.removeItem(key)}catch{}for(const k of allIds)$(k).value=$(k).tagName==='SELECT'?'?':'';storedExtra={};planRows=[];monthlyRecords={};phaseLocked=false;gainDay='';$('save').checked=false;loadMonth(japanMonth());text('migration','');text('saved','保存データ消去');render();};
 for(const k of ['period','from','to'])$(k).onchange=()=>{if(k!=='period')$('period').value='custom';save();draw();};$('refresh').onclick=refresh;document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});$('assetEditor').open=!values.some(k=>$(k).value!=='');render();refresh();
 if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
boot();
