import io,json,datetime as dt,urllib.request
import pandas as pd,yfinance as yf
from pathlib import Path
market={}
for key,ticker in [('SPX','^GSPC'),('NDX','^NDX'),('TQQQ','TQQQ'),('QLD','QLD'),('IEI','IEI')]:
    f=yf.download(ticker,start='1990-01-01',auto_adjust=False,progress=False,threads=False)
    col='Adj Close' if key in ('TQQQ','QLD','IEI') else 'Close'
    x=f[col]
    if isinstance(x,pd.DataFrame): x=x.iloc[:,0]
    x=x.dropna()
    if len(x)<200: raise RuntimeError(key+' insufficient data')
    market[key]=[[str(d.date()),float(v)] for d,v in x.items()]
url='https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFF&cosd=1990-01-01'
with urllib.request.urlopen(url,timeout=60) as r: f=pd.read_csv(io.BytesIO(r.read()))
f.iloc[:,1]=pd.to_numeric(f.iloc[:,1],errors='coerce');f=f.dropna();market['DFF']=[[str(d),float(v)] for d,v in f.itertuples(index=False,name=None)]
if len(market['DFF'])<200: raise RuntimeError('DFF insufficient data')
Path('market.json.tmp').write_text(json.dumps(market,separators=(',',':'),allow_nan=False))
Path('market.json.tmp').replace('market.json')
