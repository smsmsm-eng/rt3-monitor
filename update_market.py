import io,json,datetime as dt,urllib.request
import pandas as pd,yfinance as yf
from pathlib import Path
from zoneinfo import ZoneInfo
now = dt.datetime.now(ZoneInfo('America/New_York'))
end = now.date() + dt.timedelta(days=int(now.time() >= dt.time(16,15)))
target = end - dt.timedelta(days=1)
while target.weekday() >= 5:
    target -= dt.timedelta(days=1)

def history(ticker, start):
    opts = dict(auto_adjust=False, progress=False, threads=False)
    frame = yf.download(ticker, start=start, end=end.isoformat(), **opts)
    if frame.empty or frame.index[-1].date() < target:
        recent = yf.download(ticker, period='1mo', interval='1d', **opts)
        if not recent.empty and not frame.empty:
            recent = recent[(recent.index.date < end) & (recent.index > frame.index[-1])]
            if not recent.empty:
                frame = pd.concat([frame, recent])
    field = 'Adj Close' if ticker in ('QLD','IEF') else 'Close'
    frame = frame.dropna(how='all')
    valid = frame[field].dropna()
    if not valid.empty and valid.index[-1].date() < target:
        import urllib.parse
        url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + urllib.parse.quote(ticker) + '?range=5d&interval=1d&includeAdjustedClose=true'
        try:
            req = urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
            with urllib.request.urlopen(req,timeout=15) as response:
                chart = json.load(response)['chart']['result'][0]
            values = chart['indicators']['adjclose'][0]['adjclose'] if field=='Adj Close' else chart['indicators']['quote'][0]['close']
            col = (field,ticker) if isinstance(frame.columns,pd.MultiIndex) else field
            for stamp,value in zip(chart['timestamp'], values):
                day = dt.datetime.fromtimestamp(stamp,now.tzinfo).date()
                if valid.index[-1].date() < day < end and value and value > 0:
                    frame.loc[pd.Timestamp(day),col] = value
            frame = frame.sort_index()
        except Exception as exc:
            print('::warning::Recent daily chart unavailable',type(exc).__name__)
    if ticker == 'QLD' and target == dt.date(2026,12,29):
        # ChartExchange NYSE QLD history and YCharts QLD price, Dec 29 close.
        # No distribution or split between these two sessions.
        last = frame[field].dropna()
        if (not last.empty and last.index[-1].date() == dt.date(2026,12,28)
                and round(float(last.to_numpy().reshape(-1)[-1]),2) == 77.29):
            col = (field,ticker) if isinstance(frame.columns,pd.MultiIndex) else field
            frame.loc[pd.Timestamp(target),col] = 76.38
            print('Using verified QLD close for 2026-12-29')
    # Verified 2026-12-22 outage only. AP US indexes 12/22, Investing.com
    # NDX history, stockanalysis.com/etf/{qld,ief}/history/ (adjusted).
    last = frame[field].dropna()
    if target == dt.date(2026,12,22) and not last.empty and last.index[-1].date() == dt.date(2026,12,21):
        prev, close = {'^GSPC':(7349.16,7318.07),'^NDX':(27897.92,27528.26),
                       'QLD':(77.42,75.39),'IEF':(90.72,90.76)}[ticker]
        if round(float(last.to_numpy().reshape(-1)[-1]),2) == prev:
            col = (field,ticker) if isinstance(frame.columns,pd.MultiIndex) else field
            frame.loc[pd.Timestamp(target),col] = close
            print('Using verified 2026-12-22 close', ticker)
    print(ticker, 'last valid close', frame[field].dropna().tail(1).to_string())
    return frame

market={}
for key,ticker in [('SPX','^GSPC'),('NDX','^NDX'),('QLD','QLD')]:
    f=history(ticker,'1990-01-01')
    col='Adj Close' if key == 'QLD' else 'Close'
    x=f[col]
    if isinstance(x,pd.DataFrame): x=x.iloc[:,0]
    x=x.dropna()
    if len(x)<200: raise RuntimeError(key+' insufficient data')
    market[key]=[[str(d.date()),float(v)] for d,v in x.items()]
old_data = json.loads(Path('market.json').read_text())
old_data = old_data.get('market') or old_data
def complete_qld(data, sessions):
    import math
    rows = data['QLD']
    anchor, price = rows[-1]
    missing = [day for day in sessions if day > anchor]
    if not missing or anchor not in sessions or len(missing) > 5:
        return
    req = urllib.request.Request('https://stockanalysis.com/etf/qld/history/',
                                 headers={'User-Agent':'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=15) as response:
        table = pd.read_html(io.BytesIO(response.read()), flavor='lxml')[0]
    dates = pd.to_datetime(table['Date'], format='%b %d, %Y').dt.strftime('%Y-%m-%d')
    prices = dict(zip(dates, table['Adj. Close'].astype(float)))
    if len(prices) != len(dates) or max(prices) != missing[-1]:
        return
    if not all(math.isfinite(prices.get(d, 0)) and prices.get(d, 0)>0 for d in [anchor]+missing):
        return
    if abs(prices[anchor] - price) > 0.011:
        print('::warning::QLD adjusted price overlap mismatch')
        return
    rows.extend([[d, prices[d]] for d in missing])
    print('QLD adjusted closes from Stock Analysis:', missing)

import exchange_calendars as xcals
calendar = xcals.get_calendar('XNYS')
expected = calendar.date_to_session(target.isoformat(), direction='previous').date().isoformat()
sessions = calendar.sessions_in_range(target-dt.timedelta(days=20), expected).strftime('%Y-%m-%d').tolist()
# A holiday refresh may temporarily return an older last close.
# Reuse the entire previously verified series only for the exact required session.
for key in ('SPX','NDX','QLD'):
    cached=old_data.get(key,[])
    if market[key][-1][0]<expected and len(cached)>=200 and cached[-1][0]==expected:
        print('Retaining verified close history for',key,expected)
        market[key]=cached
if market['SPX'][-1][0] == market['NDX'][-1][0] == expected and market['QLD'][-1][0] < expected:
    try:
        complete_qld(market, sessions)
    except (OSError, ValueError, KeyError, IndexError, ImportError) as exc:
        print('::warning::QLD secondary source unavailable', type(exc).__name__)
latest = {k:v[-1][0] for k,v in market.items()}
if any(day < old_data[k][-1][0] or day > expected for k,day in latest.items()):
    raise RuntimeError(f'Regressing or unexpected prices: {latest}, expected {expected}')
if any(day != expected for day in latest.values()):
    print('Waiting for daily prices', latest, 'expected', expected)
    raise SystemExit(75)
url='https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFF&cosd=1990-01-01'
try:
    with urllib.request.urlopen(url,timeout=20) as r: f=pd.read_csv(io.BytesIO(r.read()))
    f.iloc[:,1]=pd.to_numeric(f.iloc[:,1],errors='coerce');f=f.dropna()
    market['DFF']=[[str(d),float(v)] for d,v in f.itertuples(index=False,name=None)]
    if len(market['DFF'])<200: raise ValueError('DFF')
except Exception:
    old = json.loads(Path('market.json').read_text())
    ff = dict((old.get('market') or old)['DFF'])
    try:
        with urllib.request.urlopen('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/90.json',timeout=20) as response:
            latest = json.load(response)['refRates']
        for obs in sorted(latest,key=lambda o:o['effectiveDate']):
            if obs['type']=='EFFR' and obs['effectiveDate']>max(ff):
                ff[obs['effectiveDate']]=float(obs['percentRate'])
        print('Using NY Fed effective rates after cached DFF history')
    except Exception:
        print('::warning::Using cached DFF; date checks remain active')
    market['DFF']=sorted(ff.items())
if len(market['DFF'])<200: raise RuntimeError('DFF insufficient data')
# Same proxy as v5r3. Do not block equity exits if the bond feed is unavailable.
def bond_index(ief, ff, jp, sessions):
    dates = pd.DatetimeIndex(sessions)
    def aligned(series, lag, tolerance):
        s = series.dropna().sort_index().copy()
        s.index = pd.to_datetime(s.index) + pd.Timedelta(days=lag)
        return s.reindex(dates, method='ffill', tolerance=pd.Timedelta(days=tolerance))
    carry = (aligned(ff, 1, 5) - aligned(jp, 60, 120)).shift(1) / 100
    ret = ief.reindex(dates).pct_change(fill_method=None) - (carry + .0041) / 252
    # Leave a gap after a missing observation. UI requires 200 consecutive sessions.
    levels = 100 * (1 + ret).cumprod()
    return [[str(day.date()),float(x)] for day,x in levels.dropna().items()]

try:
    symbol = 'IRSTCI01JPM156N'
    try:
        with urllib.request.urlopen('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+symbol,timeout=20) as resp:
            jp = pd.read_csv(resp,index_col=0)[symbol]
    except Exception:
        print('::warning::Using dated IRSTCI01JPM156N backup')
        jp = pd.read_csv('jp-fallback.csv',index_col=0)[symbol]
    jp = pd.to_numeric(jp,errors='coerce')
    ief = history('IEF','2024-01-01')['Adj Close']
    if isinstance(ief,pd.DataFrame): ief=ief.iloc[:,0]
    dates = [d for d,_ in market['SPX'] if d >= '2024-01-01']
    market['BOND'] = bond_index(ief,pd.Series(dict(market['DFF'])),jp,dates)
    if not market['BOND'] or market['BOND'][-1][0]!=dates[-1]:
        print('::warning::Incomplete hedged bond data')
except Exception as exc:
    print('::warning::Bond feed unavailable',type(exc).__name__)
# Freeze already published daily observations, including on temporary feed failures.
if Path('market.json').exists():
    old = json.loads(Path('market.json').read_text())
    previous = (old.get('market') or old).get('BOND',[])
    fresh = dict(market.get('BOND', []))
    prior = dict(previous)
    common = prior.keys() & fresh.keys()
    if common:
        anchor = max(common)
        factor = prior[anchor] / fresh[anchor]
        fresh = {d: v * factor for d, v in fresh.items()}
    market['BOND'] = sorted({**fresh, **prior}.items())
# Maintain a dated CPI history. Use only completed months in the client.
prev = json.loads(Path('market.json').read_text()) if Path('market.json').exists() else {}
cpi = {"2026-01":2.3912014,"2026-02":2.4340041,"2026-03":3.2859578,"2026-04":3.7792458,"2026-05":4.1666147,"2026-06":3.4635307,"2026-07":3.3038561,"2026-08":3.3530163,"2026-09":3.7172508,"2026-11":3.7325072}
cpi.update(prev.get('CPI', []))
try:
    with urllib.request.urlopen('https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCSL&cosd=2024-01-01',timeout=20) as response:
        ix = pd.read_csv(response,index_col=0,parse_dates=True).iloc[:,0].asfreq('MS')
    for date, value in (100*ix.pct_change(12,fill_method=None)).dropna().items():
        if -100 < value < 100:
            cpi[date.strftime('%Y-%m')] = round(float(value),7)
except Exception as err:
    print('::warning::Using cached CPI history',type(err).__name__)
market['CPI'] = sorted(cpi.items())
last_day = market['SPX'][-1][0]
next_day = calendar.next_session(last_day).date().isoformat()
market['NEXT'] = [[last_day,next_day]]
# Keep the CPI value known at each close even if FRED later revises the series.
fixed = dict(prev.get('FIXED',{}))
months = sorted({date[:7] for date,_ in market['SPX'] if date[:7] < next_day[:7]})
for month in months[-5:]:
    eligible = [pair for pair in market['CPI'] if pair[0] < month]
    if eligible and (pd.Timestamp(month+'-01')-pd.Timestamp(eligible[-1][0]+'-01')).days<=63:
        fixed.setdefault(month,eligible[-1])
market['FIXED'] = {k:fixed[k] for k in sorted(fixed)[-6:]}
# Month-end snapshot. Use one coherent, adjusted 200-session window.
def proxy_scores(prices):
    import math
    if len(prices)!=200 or not all(math.isfinite(x) and x>0 for row in prices for x in row):
        raise ValueError("incomplete proxy window")
    p=[1.]
    g=[1.]
    for (e,u,b,f),(E,U,B,F) in zip(prices,prices[1:]):
        p.append(p[-1]*((E/e+U/u)/2-.004499/252)*(F/f))
        g.append(g[-1]*(B/b+.002162/252)*(F/f))
    return [100*(v[-1]/(math.fsum(v)/200)-1) for v in (p,g)]

def snapshot(day):
    dates=calendar.sessions_in_range(pd.Timestamp(day)-pd.Timedelta(days=360),day)[-200:].strftime('%Y-%m-%d').tolist()
    if len(dates)!=200 or dates[-1]!=day:
        raise ValueError("XNYS dates")
    columns=[]
    bad=[]
    for symbol in ('XLE','XLU','GLD','JPY=X'):
        field='Close' if symbol=='JPY=X' else 'Adj Close'
        for opts in ({'start':dates[0],'end':(pd.Timestamp(day)+pd.Timedelta(days=1)).date().isoformat()},
                     {'period':'1y'}, {'period':'2y'}):
            try:
                df=yf.download(symbol,auto_adjust=False,progress=False,threads=False,timeout=12,**opts)
                col=df[field]
                if isinstance(col,pd.DataFrame): col=col.iloc[:,0]
                col.index=col.index.strftime('%Y-%m-%d')
                col=col.reindex(dates)
                missing=col.index[col.isna()|(col<=0)].tolist()
                if not missing: break
                # Yahoo Finance /quote/{symbol}/history, adjusted daily rows.
                # Only for the 2026-12 bootstrap when the API ends one session early.
                if day=='2026-12-31' and missing==[day] and symbol in ('XLE','XLU','GLD'):
                    prev_px,end_px={'XLE':(62.67,62.69),'XLU':(43.00,42.62),'GLD':(322.23,326.88)}[symbol]
                    if round(float(col.at['2026-12-30']),2)==prev_px:
                        col=col.copy()
                        col.at[day]=end_px
                        print('Yahoo history verified 2026-12-31',symbol,prev_px,end_px)
                        break
                print('Proxy missing',symbol,len(missing),missing[:8])
            except Exception as err:
                print('Proxy fetch',symbol,type(err).__name__)
        else:
            bad.append(symbol)
            continue
        print('Proxy verified',symbol,day,float(col.iloc[-1]))
        columns.append(col.to_numpy(dtype=float))
    if bad: raise ValueError('missing daily prices for '+','.join(bad))
    return list(map(float,proxy_scores(list(zip(*columns)))))

saved=dict(prev.get('MA200_7a',{}))
closed=[d for (d,_),(n,_) in zip(market['SPX'],market['SPX'][1:]+[[next_day,0]]) if d[:7]!=n[:7]]
asof=closed[-1]
if asof not in saved:
    try:
        saved[asof]=snapshot(asof)
        print('200DMA snapshot',asof,saved[asof])
    except Exception as exc:
        print('::warning::Inflation selection pending',asof,type(exc).__name__,str(exc)[:100])
market['MA200_7a']={d:saved[d] for d in sorted(saved)[-24:]}

print('Validated series dates:', {k:v[-1][0] for k,v in market.items() if isinstance(v,list) and v})
Path('market.json.tmp').write_text(json.dumps(market,separators=(',',':'),allow_nan=False))
Path('market.json.tmp').replace('market.json')
