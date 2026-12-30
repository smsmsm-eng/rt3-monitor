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
print('Validated series dates:', {k:v[-1][0] for k,v in market.items() if v})
Path('market.json.tmp').write_text(json.dumps(market,separators=(',',':'),allow_nan=False))
Path('market.json.tmp').replace('market.json')
