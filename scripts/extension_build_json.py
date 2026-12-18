# Part 10 helper, as run in the build workspace (paths are that workspace's; adjust before rerunning). Needs LibreOffice for recalculation.
import json, numpy as np, openpyxl
g=json.load(open('/home/claude/nvo/grid.json')); facts=json.load(open('/tmp/facts.json'))
v=openpyxl.load_workbook('/home/claude/nvo/NVO_Financial_Model_v2.xlsx',data_only=True)
c=v['Comps']; d=v['DCF']; s=v['Income_Statement']; b=v['Balance_Sheet']
ebitda26=s['G32'].value; sales26=s['G5'].value; nd=b['C30'].value; sh26=s['G29'].value
def pct(a,q): return float(np.percentile(a,q))  # same as Excel PERCENTILE.INC
evx=[c.cell(r,7).value for r in range(6,14)]; evs=[c.cell(r,8).value for r in range(6,14)]
imp=lambda m,metric:(m*metric-nd)/sh26
ff=[]
ff.append(dict(k="52-week trading range",lo=35.12,hi=64.16,src="StockAnalysis, 16-Dec-2026"))
ff.append(dict(k="Peer EV/EBITDA (25th to 75th percentile)",lo=imp(pct(evx,25),ebitda26),hi=imp(pct(evx,75),ebitda26),mid=d['B88'].value,src=f"Peer 2026E EV/EBITDA {pct(evx,25):.1f}x to {pct(evx,75):.1f}x on NVO 2026E EBITDA"))
ff.append(dict(k="Peer EV/Sales (25th to 75th percentile)",lo=imp(pct(evs,25),sales26),hi=imp(pct(evs,75),sales26),mid=d['B89'].value,src=f"Peer 2026E EV/Sales {pct(evs,25):.1f}x to {pct(evs,75):.1f}x on NVO 2026E sales"))
sg=g['Base']['sens_g']; sx=g['Base']['sens_x']
inner=lambda t:[t[r][cc] for r in (1,2,3) for cc in (1,2,3)]
ff.append(dict(k="DCF, Gordon growth (WACC 7.1% to 8.1%, g 2.0% to 3.0%)",lo=min(inner(sg)),hi=max(inner(sg)),mid=g['Base']['gordon'],src="DCF sensitivity table"))
ff.append(dict(k="DCF, exit multiple (WACC 7.1% to 8.1%, 15x to 17x)",lo=min(inner(sx)),hi=max(inner(sx)),mid=g['Base']['exit'],src="DCF sensitivity table"))
ff.append(dict(k="Weighted target, bear to bull scenario",lo=g['Bear']['weighted'],hi=g['Bull']['weighted'],mid=g['Base']['weighted'],src="Model scenarios: growth ±5 pts, amycretin ±25%"))
fe=39.61/12.17
ff.append(dict(k="Re-rating: 12x to 20x forward earnings",lo=12*fe,hi=20*fe,src=f"Forward EPS USD {fe:.2f} (price / forward P/E 12.17)"))
years=['2021A','2022A','2023A','2024A','2025A','2026E','2027E','2028E','2029E','2030E']
names={'Ozempic':'Ozempic','Rybelsus':'Rybelsus','Victoza':'Victoza','Wegovy':'Wegovy','Saxenda':'Saxenda','Oral Amycretin (projected)':'Oral amycretin','Insulin (aggregated)':'Insulin','Other Diabetes':'Other diabetes','Rare Disease (aggregated)':'Rare disease'}
rev={sc:{names[k]:[round(x/1000,3) for x in vals] for k,vals in g[sc]['rev'].items()} for sc in ['Base','Bull','Bear']}
oz={k:dict(w=round(x['weighted'],2),oz2030=round(x['rev']['Ozempic'][-1]/1000,2),tot2030=round(sum(y[-1] for y in x['rev'].values())/1000,2)) for k,x in g['ozempic'].items()}
vb=v['Variance_Bridge']
walk=[[vb[f'A{r}'].value,round(vb[f'B{r}'].value,3)] for r in range(5,13)]
out=dict(years=years,rev=rev,scen={sc:dict(w=round(g[sc]['weighted'],2),gordon=round(g[sc]['gordon'],2),exit=round(g[sc]['exit'],2),eps2030=round(g[sc]['eps'][-1],2),ebitm2030=round(g[sc]['ebitm'][-1],4)) for sc in g if sc in('Base','Bull','Bear')},
  ff=[{k:(round(x,2) if isinstance(x,float) else x) for k,x in r.items()} for r in ff],
  px=dict(now=39.61,nowDate="16-Dec-2026",pitch=45.76,pitchDate="7-May-2026",target=round(g['Base']['weighted'],2),analyst=44.75,fwdEps=round(fe,3),fwdPE=12.17,lillyPE=41.67,novoPEnorm=9.82),
  oz=oz, walk=walk, medicare=facts,
  mult=dict(pitch=dict(novo_evebitda=round(c['G5'].value,1),lilly_evebitda=round(c['G6'].value,1),novo_pe=round(c['I5'].value,1),lilly_pe=27.2)))
json.dump(out,open('/home/claude/data/extension/nvo_extension.json','w'),indent=1)
for r in out['ff']: print(r['k'],r['lo'],r['hi'],r.get('mid'))
print(out['scen']); print(oz); print(walk)
