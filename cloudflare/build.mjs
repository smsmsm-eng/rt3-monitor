import { readFile, writeFile } from 'node:fs/promises';
const paths={'index.html':'text/html; charset=utf-8','rt3.js':'text/javascript; charset=utf-8','sw.js':'text/javascript; charset=utf-8','market.json':'application/json; charset=utf-8'};
const assets={};
for(const [file,type] of Object.entries(paths)){
  const body=await readFile(new URL('../'+file,import.meta.url),'utf8');
  if(file==='market.json'){
    const m=JSON.parse(body);
    for(const k of ['SPX','NDX','QLD','DFF'])if(!Array.isArray(m[k])||m[k].length<200)throw Error('Invalid market data: '+k);
  }
  assets['/'+file]={type,body};
}
await writeFile(new URL('./assets.generated.mjs',import.meta.url),'export const assets = '+JSON.stringify(assets)+';\n','utf8');
