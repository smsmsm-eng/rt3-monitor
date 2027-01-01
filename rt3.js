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
 bindRetreat(h,sp,m.BOND);return {sp,nd,ql,h,adaptive:adaptive(m,h,ql)};
}
function adaptive(m,h,ql){
 const seed={"2026-01":2.3912014,"2026-02":2.4340041,"2026-03":3.2859578,"2026-04":3.7792458,"2026-05":4.1666147,"2026-06":3.4635307,"2026-07":3.3038561,"2026-08":3.3530163,"2026-09":3.7172508,"2026-11":3.7325072};
 const cp=Object.entries({...seed,...Object.fromEntries(m.CPI||[])}).filter(([d,v])=>Number.isFinite(v)).sort();
 const sp=rows(m.SPX,200), trail=[], last=sp.at(-1)?.d;
 const next=m.NEXT?.[0]?.[0]===last?m.NEXT[0][1]:last==='2026-12-31'?'2027-01-04':null;
 for(let i=Math.max(199,sp.length-125);i<sp.length;i++){
  const {d,p,m:avg}=sp[i], mo=d.slice(0,7);
  const following=sp[i+1]?.d||next;
  if(!following && d.slice(8)>='26'){
    const t=new Date(d+'T00:00:00Z');do{t.setUTCDate(t.getUTCDate()+1)}while([0,6].includes(t.getUTCDay()));
    if(t.toISOString().slice(0,7)!==mo)return null;
  }
  if(!following||following.slice(0,7)===mo)continue;
  const pair=m.FIXED?.[mo]||cp.filter(([date])=>date<mo).at(-1);
  if(!pair)continue;
  const [date,v]=pair;
  if((Date.parse(mo+'-01')-Date.parse(date+'-01'))/86400000>63)return null;
  trail.push({d,date,v,above:p>=avg,hit:v>=3&&p>=avg});
 }
 let count=0,known=false;
 const byDate=new Map(ql.map(t=>[t.d,t]));
 for(const z of h){
  const q=byDate.get(z.d);
  if(z.position===0||q?.dev!=null&&q.dev<=-5){count=0;known=true}
  else if(z.position===null||q?.dev==null)known=false;
  else if(q.trigger)count++;
 }
 const recent=trail.slice(-3);
 if(!known||recent.length!==3)return null;
 const scores=m.MA200_7a?.[recent[2].d];
 return {recent,scores,hits:recent.filter(r=>r.hit).length,count};
}
function selectSlot(scores,prior){
 if(!Array.isArray(scores)||scores.length!==2||!scores.every(Number.isFinite))return 'pending';
 const [p,g]=scores;
 if(Math.max(p,g)<0)return 'cash';
 return g>p||g===p&&prior==='gold'?'gold':'power';
}
function targets(a,z,late){
 const w=late?.5:1, slot=a.hits>=2?w*0.6:0, risk=w-slot;
 const power=a.choice==='power'?slot:0,gold=a.choice==='gold'?slot:0;
 const dest=z.position===0?z.retreat?.dest:'normal';
 if(!['normal','cash','bond'].includes(dest))return null;
 const lev=dest==='normal'?risk*(2/3)**a.count:0;
 const bond=dest==='cash'?0:1-w+(dest==='bond'?risk:0);
 return [lev,power,bond,gold,Math.max(0,1-lev-slot-bond)+(slot-power-gold)];
}
function orders7(x,t,prev,z,pending=false){
 const held=[x.lev,x.power,x.bond,x.gold],total=held.reduce((s,n)=>s+n,x.cash);
 const reset=x.phase==='late'&&(x.trim==='yes'||x.lev+x.power+x.gold>total*.60);
 const change=held.map((n,i)=>reset||!prev||x.trade==='first'||Math.abs(t[i]-prev[i])>1e-9);
 const add=z.position?x.bondCash:0,park=z.position?0:x.bondCash;
 const gaps=held.map((n,i)=>pending&&(i===1||i===3)?0:total*t[i]-n);
 const sell=gaps.map((d,i)=>change[i]?Math.max(0,-d):0);
 const need=gaps.map((d,i)=>change[i]||add>0?Math.max(0,d):0);
 const sum=need.reduce((s,n)=>s+n,0);
 const reserve=pending?Math.max(0,total*(x.phase==='late'?.3:.6)-x.power-x.gold):0;
 const available=Math.max(0,Math.min(x.cash-park-reserve,change.some(Boolean)?x.cash:add));
 const buy=need.map(n=>sum?n*Math.min(1,available/sum):0);
 return {sell,buy,reset,total,change};
}
function subtractMonths(day,months){
 const d=new Date(day+'T12:00:00Z'),n=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-months);
 const end=new Date(d);end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0);d.setUTCDate(Math.min(n,end.getUTCDate()));return d.toISOString().slice(0,10);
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

function boot(){
 const $=id=>document.getElementById(id),key='rt3.monitor.daily.v1',oldKey='rt3.monitor.input.v11',money=x=>Number.isFinite(x)?x.toLocaleString('ja-JP',{maximumFractionDigits:2})+'万円':'未入力',pct=x=>Number.isFinite(x)?(x>=0?'+':'')+x.toFixed(2)+'%':'不明';
 const text=(id,v)=>{const el=$(id);el.textContent=v;if(id==='status'){el.style.whiteSpace='pre-line';el.style.color='#fff';el.style.background='#092044'}};
 const ids=['net','lev','power','bond','gold','cash','profit','bondCash','trade','phase','legacyOK','trim','gain','costL','costB','houseHold'];
 const numbers=['net','lev','power','bond','gold','cash','profit','bondCash','costL','costB'];const checks=['legacyOK','houseHold'];
 let confirmed=null,model=null,ready=false,latest=null,cutoff='',phaseLocked=false,gainDay='',refreshing=false;
 function num(k){const v=$(k).value.trim();return v!==''&&Number.isFinite(+v)&&+v>=0?+v:null}
 function amounts(){const x={};for(const k of ids)x[k]=numbers.includes(k)?num(k):checks.includes(k)?$(k).checked:$(k).value;if(gainDay!==latest?.d)x.gain='?';return x;}
 function houseShort(x){return x.houseHold?1:0}
 function save(){if(!$('save').checked)return;try{const values=Object.fromEntries(ids.map(k=>[k,checks.includes(k)?$(k).checked:$(k).value]));localStorage.setItem(key,JSON.stringify({values,phaseLocked,gainDay,period:$('period').value,productVersion:7,confirmed}));text('saved','保存済み');}catch{text('saved','端末内保存に失敗しました。');}}
 function restore(){try{const raw=localStorage.getItem(key);let d;if(raw){d=JSON.parse(raw);}else{const old=localStorage.getItem(oldKey);if(!old)return;const o=JSON.parse(old);d={values:migrateDaily(o),phaseLocked:o.phaseLocked,gainDay:o.gainDay,period:o.period};$('settings').open=true;}
 for(const k of ids){if(checks.includes(k))$(k).checked=d.values?.[k]===true;else if(typeof d.values?.[k]==='string')$(k).value=d.values[k];}
 if(d.productVersion===7&&Array.isArray(d.confirmed)&&[4,5].includes(d.confirmed.length)&&d.confirmed.every(Number.isFinite)){
 confirmed=d.confirmed.slice();if(confirmed.length===4)confirmed.splice(3,0,0);
 }
 if(!Object.hasOwn(d.values||{},'gold')){
 $('gold').value='0';$('legacyOK').checked=false;$('settings').open=true;
 text('migration','200日線版へ移行しました。金の残高を確認し、商品確認欄にチェックしてください。');
 } if(d.productVersion!==7){$('legacyOK').checked=false;$('settings').open=true;$('bondCash').value='';text('migration','v7へ残高を引き継ぎました。SBIパワー・金と未配分の新規積立を入力してください。保有なしは0です。');}
  const prior=d.values||{};if(!Object.prototype.hasOwnProperty.call(prior,'houseHold')&&prior.houseDate&&Number(prior.houseNeed)>Number(prior.houseReserve)&&new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'})>=subtractMonths(prior.houseDate,6))$('houseHold').checked=true;
 phaseLocked=d.phaseLocked===true||$('phase').value==='late';if(phaseLocked)$('phase').value='late';gainDay=d.gainDay||'';if([...$('period').options].some(o=>o.value===d.period))$('period').value=d.period;$('save').checked=true;
 }catch{text('migration','残高を再入力してください。');}}
 function row(parent,name,value,detail=''){const d=document.createElement('div');d.className='row';const l=document.createElement('span');l.textContent=name;d.append(l);if(value!==null){const b=document.createElement('strong');b.textContent=value;d.append(b)}parent.append(d);if(detail){const p=document.createElement('p');p.className='muted';p.textContent=detail;parent.append(p)}}
 function displayAlloc(parent,parts,note=''){
 parent.replaceChildren();const valid=parts.every(x=>Number.isFinite(x[1])&&x[1]>=0),sum=valid?parts.reduce((s,x)=>s+x[1],0):0;
 const bar=document.createElement('div');bar.className='allocbar';bar.setAttribute('role','img');bar.setAttribute('aria-label',valid&&sum>0?parts.map(([n,v])=>n+' '+(100*v/sum).toFixed(1)+'%').join('、'):'残高未入力または0');
 if(valid&&sum>0){for(const [name,v,c] of parts)if(v>0){const s=document.createElement('span');s.style.width=100*v/sum+'%';s.style.background=c;s.title=name;const ratio=v/sum,label=ratio>=.33?name.replace('（米国債）',''):name==='運用現金'?'現金':name.startsWith('2016')?'2016':name==='SBIパワー'?'パワー':name==='金'?'金':'レバナス';
 s.textContent=ratio>=.24?label+'\n'+(100*ratio).toFixed(0)+'%':ratio>=.15?(100*ratio).toFixed(0)+'%':'';bar.append(s)}}else{const s=document.createElement('span');s.className='emptybar';s.textContent=valid?'残高0':'残高確認待ち';bar.append(s)}parent.append(bar);
 const table=document.createElement('div');table.className='allocvalues';
 for(const [name,v,c] of parts){const item=document.createElement('div'),n=document.createElement('small'),dot=document.createElement('i'),p=document.createElement('strong'),m=document.createElement('span');dot.style.background=c;n.append(dot,name);p.textContent=valid&&sum>0?(100*v/sum).toFixed(1)+'%':'—';m.textContent=money(v);item.append(n,p,m);table.append(item)}parent.append(table);
 const caption=document.createElement('p');caption.className='muted allocnote';caption.textContent=(valid?'合計 '+money(sum):'')+(note?(valid?' ／ ':'')+note:'');parent.append(caption);
 }
 const parts=(l,p,b,g,c)=>[['auレバナス',l,'#28dbff'],['SBIパワー',p,'#50efa6'],['2016（米国債）',b,'#ffa287'],['金',g,'#ffda55'],['運用現金',c,'#cc98ff']];
 function render(){const x=amounts(),z=latest,q=model?.ql.at(-1);
 $('gainBox').hidden=true;
 text('phaseNotice',x.phase==='late'?'保全期｜レバナス＋SBIパワー＋金が60%超で目標へ調整。下限なし。形成期には戻りません。':x.net>=20000?'税引後2億円に到達。設定で保全期を選び、移行調整の状況を確認してください。退避中は退避を優先。':'税引後総金融資産が一度でも2億円に達したら、設定で保全期に変更してください。');
 $('trimBox').hidden=x.phase!=='late';$('phase').disabled=phaseLocked;
 $('cashDetails').open=$('cashDetails').open||!!(x.profit||x.bondCash);

 displayAlloc($('actual'),parts(x.lev,x.power,x.bond,x.gold,x.cash));
 const tiles=$('tiles');tiles.replaceChildren();
 $('bondDecision').style.whiteSpace='pre-line';
 text('bondDecision',(ready?'':refreshing?'更新中・参考 ':'参考・注文保留 ')+bondText(z));
 if(z){for(const [n,v,note] of [['SPX 150DMA',pct(z.dev),'SELL '+z.count+'営業日'],['FF金利',Number.isFinite(+z.ff?.[1])?(+z.ff[1]).toFixed(2)+'%':'不明','3%超'],['NDX 200DMA',pct(z.nd?.dev),'発動条件 −2.5未満'],['NDX 15日ボラ',Number.isFinite(z.nd?.v)?z.nd.v.toFixed(2)+'%':'不明','30/25・60/55'],['QLD 50DMA',pct(q?.dev),q?.trigger?'新規利確':'＋10 / −5'],['米国債 200DMA',z.bondNow?pct((z.bondNow.p/z.bondNow.ma-1)*100):'不明',!z.bondNow?'判定保留':z.bondNow.p>=z.bondNow.ma?'新規退避なら2016':'新規退避なら円現金']]){const t=document.createElement('div');t.className='tile';const k=document.createElement('small');k.textContent=n;const v1=document.createElement('div');v1.className='num';v1.textContent=v;const s=document.createElement('small');const [hint,color]=({
 'SPX 150DMA':['−5%以下でSELL、＋2.5%以上で解除｜'+note,z.ds?'#ff8585':z.dev>=2.5?'#50efa6':null],
 'FF金利':['3%超（高金利）',+z.ff?.[1]>3?'#ffae63':null],
 'NDX 200DMA':['−2.5%未満（下落）',z.nd?.dev< -2.5?'#ff8585':null],
 'NDX 15日ボラ':['30%超（高ボラ）・25%未満でボラ退避解除｜60%超で緊急退避・55%未満で解除',z.nd?.v>30?'#ff8585':Number.isFinite(z.nd?.v)&&z.nd.v<25?'#50efa6':null],
 'QLD 50DMA':['＋10%以上に到達（利確）・−5%以下（押し目）'+(q?.trigger?'｜新規到達':''),q?.trigger?'#ffda65':q?.dev<=-5?'#59deff':null]
 })[n]||[note,null];s.textContent=hint;if(color){v1.style.color=color;t.style.background=color+'18'}t.append(k,v1,s);tiles.append(t);}
 text('reason',(ready?'市場判定：':'参考（注文不可）：')+([z.off?'通常DMA退避':null,z.vol?'ボラレバ退避':null,z.em?'緊急レバ退避':null].filter(Boolean).join('・')||(z.position===1?'通常保有':'確認中'))+(z.retreat?' ／ 固定先 '+(z.retreat.dest==='cash'?'円現金':z.retreat.dest==='bond'?'2016（米国債）':'判定保留'):''));}
 const d=$('orders'),project=$('project');d.replaceChildren();project.replaceChildren();
 const quick=$('quick'),check=$('productCheck');
 $('checkHome').append(check);quick.replaceChildren();project.parentElement.hidden=true;
 function edit(label,id){
 const btn=document.createElement('button');btn.textContent=label;
 btn.onclick=()=>{const target=$(id);for(let e=target;e;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true;
 target.focus({preventScroll:true});target.scrollIntoView({block:'center'})};quick.append(btn);
 }
 text('reason','');if(!ready){text('status',refreshing?'市場データを確認中':'注文は保留｜最新データを確認してください');return;}
 const a=model.adaptive;
 text('reason','');
 if(!a){text('status','月末データを更新中です。CPIと取引日を確認後に再判定します。');return}
 const late=x.phase==='late';
 const prior=confirmed?.[3]>0||(!confirmed&&x.gold>0&&!x.power)?'gold':'power';
 const choice=a.hits>=2?selectSlot(a.scores,prior):'off';
 const pending=choice==='pending';
 const t=targets({...a,choice},z,late);
 const monthly=document.createElement('div');
 monthly.className='tile';monthly.style.gridColumn='1 / -1';monthly.style.textAlign='left';
 tiles.append(monthly);
 const choiceName={off:'枠なし',cash:'円で待機',power:'SBIパワー',gold:'金（ヘッジなし）',pending:'商品選択を保留'};
 row(monthly,'インフレ枠',choiceName[choice],a.recent[2].d+' 米国月末 ／ '+a.hits+'か月該当 ／ 枠 '+(a.hits<2?0:late?30:60)+'%');
 if(selectSlot(a.scores)!=='pending'){
  row(monthly,'パワー 200日乖離',pct(a.scores[0]));
  row(monthly,'金 200日乖離',pct(a.scores[1]),'円建て代理指数。両方マイナスなら円。丸め前の値で比較。');
 }else row(monthly,'200日線データ未確定',null,pending?'保有中の枠は維持。新設分は円で待機。レバナスの退避・復帰は独立して判定します。':'枠が無効のため選択不要です。');
 const hitColor=hit=>hit?'#ff8585':'#72c5ff';
 for(const r of [...a.recent].reverse()){
 row(monthly,r.d.slice(0,7)+' 月末',r.hit?'該当':'非該当');
 monthly.lastElementChild.lastElementChild.style.color=hitColor(r.hit);
 const p=document.createElement('p');p.className='muted';
 for(const [label,c] of [[r.date+' CPI前年比 '+r.v.toFixed(2)+'%'+(r.v>=3?'（高インフレ）':'（3%未満）'),hitColor(r.v>=3)],[r.above?'SPX 200DMA以上（株高）':'SPX 200DMA未満（株安）',hitColor(r.above)]]){
 const line=document.createElement('span');line.style.display='block';line.style.color=c;line.textContent=(c===hitColor(true)?'該当　':'非該当　')+label;p.append(line)}
 monthly.append(p)}
 row(d,z.position?'通常運用':'レバナス退避中','利確 '+a.count+'回');
 if(!t){text('status','開始日の退避先データを確認中');return}
 if(!['form','late'].includes(x.phase)||!late&&x.net>=20000){text('status','設定で形成期・保全期を選択してください');edit('運用段階を設定','phase');return}
 project.parentElement.hidden=false;
 const values=[x.lev,x.power,x.bond,x.gold,x.cash],sum=values.every(Number.isFinite)?values.reduce((s,n)=>s+n,0):0;
 if(pending)project.parentElement.hidden=true;else displayAlloc(project,parts(...t.map(n=>(sum||100)*n)),sum?'入力残高での目標額':'100万円換算の例');
 const names=['auレバナス','SBIパワー','2016','金','円'];
 text('reason',pending?'インフレ枠のみ保留。既存商品は維持し、新設分は円で待機。':'目標　'+t.map((n,i)=>names[i]+' '+(100*n).toFixed(1)+'%').join(' ／ '));
 if(x.trade==='pending'){text('status','約定・受渡を確認後に残高を更新。追加注文なし');return}
 if(x.houseHold){text('status','住宅資金の確保を優先');return}
 for(const k of ['lev','power','bond','gold','cash','profit','bondCash'])if(!Number.isFinite(x[k])){text('status','残高を入力してください（保有なしは0）');edit('未入力の残高を確認',k);return}
 if(!x.legacyOK){text('status','残高を照合し、商品確認欄にチェックしてください');edit('商品を確認','legacyOK');return}
 if(x.trade==='?'||x.trade==='first'&&x.lev+x.power+x.gold+x.bond>0||x.trade==='retreated'&&x.lev>0){text('status','残高に合う運用状態を選択してください');edit('運用状態を変更','trade');return}
 if(x.profit+x.bondCash>x.cash){text('status','現金の内訳が合計を超えています');edit('現金の内訳','bondCash');return}
 if(late&&x.trim==='?'){text('status','保全期の移行調整が未実施か実施済か選択してください');edit('移行状況','trim');return}
 const plan=orders7(x,t,confirmed,z,pending);
 if(!plan.total){text('status','運用残高は0円です');return}
 const selling=plan.sell.some(n=>n>0.00005);
 const list=selling?plan.sell:plan.buy;
 const actions=list.flatMap((n,i)=>n>0.00005?[names[i]+'　約'+Math.round(n*10000).toLocaleString('ja-JP')+'円を'+(selling?'売却':'買付')]:[]);
 const color=selling?'#ff9292':actions.length?'#61deff':'#62efb3';
 text('status',actions.length?['次の取引可能日｜'+(selling?'先に売却':'買付予定'),...actions].join('\n'):'売買なし｜今回の注文はありません');
 const box=$('status');box.style.color=color;box.style.background=color+'16';
 const sub=document.createElement('small');sub.style.display='block';sub.style.color='#cbd9ed';sub.style.fontWeight='400';sub.style.fontSize='13px';
 sub.textContent='米国 '+z.d+' 終値基準'+(actions.length?'｜発注前に最新判定とSBIの余力を確認':'');box.append(sub);
 if(plan.reset)row(d,'保全期の目標へ調整',null);
 row(d,'金額は税・費用控除前の概算',null,'発注後は「注文中」を選択。受渡・残高更新後に不足分を再計算します。利確待機分は円残高に含めます。');
 if(selling||list.some(n=>n>0.00005))edit('注文状態を更新','trade');
 if(!pending&&(!confirmed||plan.change.some(Boolean)||x.bondCash>0&&z.position)){
 const done=document.createElement('button');done.textContent='約定・受渡済みの目標を記録';
 done.onclick=()=>{if(!confirm('目標への調整が完了し、未約定・受取待ちがなく、残高更新済みですか？ 記録後は次の目標変更まで差額を再注文しません。'))return;confirmed=t;if(z.position)$('bondCash').value='0';if(late)$('trim').value='done';$('trade').value=z.position?'normal':'retreated';save();render()};quick.append(done)}
 }
 const state=z=>!z||z.position===null?'':z.off?'dma':z.em?'em':z.vol?'vol':z.count?'warn':'';
 const style={dma:['#ff5475','DMAレバ退避'],em:['#b783ff','緊急レバ退避'],vol:['#ff9838','ボラレバ退避'],warn:['#ffdc36','SELL継続']};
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
 for(const n of ticks)if(n&&!refs.includes(n))s+='<path d="M48 '+y(n)+'H350" stroke="#5a749c" opacity=".4"/>';
 if(bond){
 for(const [top,bottom,color] of [[T,y(0),'#18f5ac'],[y(0),B,'#ff526d']])
 s+='<rect x="'+L+'" y="'+top+'" width="'+(R-L)+'" height="'+(bottom-top)+'" fill="'+color+'" opacity=".19"/>';
 }else{
 let runs=[];for(let i=0;i<a.length;i++){const z=hmap.get(a[i].d),st=state(z);if(!st)continue;const l=i?(x(i-1)+x(i))/2:L,r=i<a.length-1?(x(i)+x(i+1))/2:R,p=runs.at(-1);if(p&&p.st===st&&Math.abs(p.r-l)<.01)p.r=r;else runs.push({st,l,r});}for(const r of runs)s+='<rect x="'+r.l+'" y="'+T+'" width="'+Math.max(.3,r.r-r.l)+'" height="'+(B-T)+'" fill="'+style[r.st][0]+'" opacity=".22"/>';
 }
 for(const ref of new Set([0,...refs]))s+='<line x1="'+L+'" x2="'+R+'" y1="'+y(ref)+'" y2="'+y(ref)+'" stroke="#ffd454" stroke-dasharray="4 4"/>';
 const labels=ticks.sort((a,b)=>b-a).map(n=>({n,pos:y(n)}));
 labels.forEach((l,i)=>{if(i)l.pos=Math.max(l.pos,labels[i-1].pos+13)});
 for(let i=labels.length-1;i>=0;i--)labels[i].pos=Math.min(labels[i].pos,labels[i+1]?.pos-13||B);
 for(const {n,pos} of labels){
   const c=refs.includes(n)||!n?'#ffe474':'#c5daf4';
   s+='<path d="M42 '+pos+'L48 '+y(n)+'" stroke="'+c+'"/><text x="40" y="'+(pos+4)+'" font-size="11" fill="'+c+'" text-anchor="end">'+n+'%</text>';
 }
 if(bond){
 let path='',pen=false;
 a.forEach((row,i)=>{if(!Number.isFinite(row[k])){pen=false;return}
 path+=(pen?'L':'M')+x(i).toFixed(2)+' '+y(row[k]).toFixed(2)+'h0';pen=true});
 s+='<path d="'+path+'" stroke="#69dbff" stroke-width="2" stroke-linecap="round" fill="none"/>';
 }else{
 const stride=Math.max(1,Math.floor(a.length/1000)),indices=[];for(let i=0;i<a.length;i+=stride)indices.push(i);if(indices.at(-1)!==a.length-1)indices.push(a.length-1);s+='<polyline points="'+indices.map(i=>x(i).toFixed(2)+','+y(a[i][k]).toFixed(2)).join(' ')+'" fill="none" stroke="#52d6ff" stroke-width="2"/>';
 }
 for(let i=bond?0:1;i<a.length;i++){const z=hmap.get(a[i].d),prev=hmap.get(a[i-1]?.d);if(bond?z?.retreat?.date===a[i].d:z?.position===0&&prev?.position===1){const c=bond?'#ffe08b':style[state(z)]?.[0]||'#ff5475';s+='<path d="M '+(x(i)-3)+' '+T+' L '+(x(i)+3)+' '+T+' L '+x(i)+' '+(T+6)+' Z" fill="'+c+'" />';}}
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
   s+='<text x="48" y="174" font-size="11" fill="#29ffd1">'+raw+'</text>';
   if(ma)s+='<text x="144" y="174" font-size="11" fill="#dfabff">'+(raw==='QLD'?50:raw==='SPX'?150:200)+'DMA</text>';
   for(const n of new Set([low,high]))s+='<path d="M48 '+py(n)+'H350" stroke="#5a749c"/><text x="44" y="'+(py(n)+3)+'" text-anchor="end" font-size="10" fill="#bfd3e6">'+Number(n.toPrecision(5))+'</text>';
   for(const field of ma?['p','m']:['p']){
     let path='',pen=false;
     a.forEach((q,i)=>{if(!Number.isFinite(q[field])){pen=false;return}
       path+=(pen?'L':'M')+x(i).toFixed(2)+' '+py(q[field]).toFixed(2)+'h0';pen=true});
     s+='<path d="'+path+'" stroke="'+(field==='p'?'#29ffd1':'#dfabff')+'" stroke-width="1.6" stroke-linecap="round" fill="none"/>';
   }
 }
 s+='<text x="'+L+'" y="'+(bottom+18)+'" fill="#c5daf4" font-size="10">'+a[0].d+'</text><text x="'+R+'" y="'+(bottom+18)+'" fill="#c5daf4" font-size="10" text-anchor="end">'+end.d+'</text><line id="cursor" x1="0" x2="0" y1="'+T+'" y2="'+bottom+'" stroke="white" opacity="0"/></svg>';const host=document.createElement('div');host.innerHTML=s;div.append(host);const svg=host.querySelector('svg'),cursor=host.querySelector('#cursor');function inspect(e){const r=svg.getBoundingClientRect();if(!r.width)return;const i=Math.max(0,Math.min(a.length-1,Math.round(((e.clientX-r.left)/r.width*W-L)/(R-L)*(a.length-1))));cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));cursor.setAttribute('opacity',.8);showPoint(a[i]);}svg.addEventListener('pointerdown',inspect);svg.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)inspect(e)});const leg=document.createElement('div');leg.className='legend';for(const [c,n] of (bond?[['#18f5ac','0%以上 2016'],['#ff526d','0%未満 円現金']]:Object.values(style))){const l=document.createElement('span'),i=document.createElement('i');i.style.background=c;l.append(i,n);leg.append(l)}const reftext=document.createElement('small');reftext.textContent=bond?'▼ 退避開始　色は各日の参考判定。退避先は開始時に固定。過去の退避も開始日の200日平均で判定。':'閾値：'+refs.join(' / ')+'%　▼退避成立';div.append(leg,reftext);return div;}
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
 if(!reuse){const m=j.market||j;const obj={MA200_7a:m.MA200_7a,FIXED:m.FIXED,CPI:m.CPI,NEXT:m.NEXT,BOND:Array.isArray(m.BOND)?m.BOND:[]};for(const k of ['SPX','NDX','QLD','DFF']){if(!Array.isArray(m[k]))throw Error(k);obj[k]=m[k].filter(x=>x[0]<=cutoff);}mdl=calculate(obj);}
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
 $('forget').onclick=()=>{if(!confirm('旧画面を含む端末保存データと入力を消去しますか？'))return;try{localStorage.removeItem(key);localStorage.removeItem(oldKey)}catch{}for(const k of ids){if(checks.includes(k))$(k).checked=false;else $(k).value=$(k).tagName==='SELECT'?'?':(['profit','bondCash'].includes(k)?'0':'');}confirmed=null;phaseLocked=false;gainDay='';$('save').checked=false;text('migration','');text('saved','保存データ消去');render();};
 $('period').onchange=()=>{save();draw();};$('refresh').onclick=refresh;document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});refresh();
 if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
boot();
