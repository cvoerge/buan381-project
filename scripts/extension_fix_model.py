# Part 10 helper, as run in the build workspace (paths are that workspace's; adjust before rerunning). Needs LibreOffice for recalculation.
import openpyxl, copy
from openpyxl.comments import Comment
from openpyxl.styles import Font, PatternFill
from openpyxl.chart import BarChart, Reference
wb=openpyxl.load_workbook('orig.xlsx')
BLUE=Font(name='Arial',color='0000FF'); BLK=Font(name='Arial',color='000000'); GRN=Font(name='Arial',color='008000')
def note(c,t): c.comment=Comment(t,'Model review, Dec 2026')
def setv(ws,addr,val,font=None,cmt=None):
    c=ws[addr]; c.value=val
    if font: f=copy.copy(c.font); c.font=Font(name=f.name or 'Arial',size=f.size,bold=f.bold,italic=f.italic,color=font.color)
    if cmt: note(c,cmt)
    return c
# 1 Historical_Inputs gross profit bug (was sales + CER growth)
hi=wb['Historical_Inputs']
for col in 'BCDEF':
    setv(hi,f'{col}10',f'={col}6+{col}9')
note(hi['B10'],'Fixed: was =B6+B8 (net sales + CER growth %), which returned net sales. Gross profit = net sales + COGS (COGS is negative).')
setv(hi,'A44','Net cash/(debt), as reported incl. leases (negative = net debt)')
note(hi['A44'],'Sign convention clarified: AR2025 reports net cash/(debt). The DCF uses borrowings minus cash from Balance_Sheet!C30 (USD 15.3bn net debt).')
# 2 Comps
cp=wb['Comps']
tick=['NVO','LLY','MRK','PFE','AZN','SNY','GSK','ABBV','JNJ']
for i,t in enumerate(tick): setv(cp,f'A{5+i}',t)
note(cp['A5'],'Tickers were Excel stock data types that returned #VALUE!; replaced with plain text.')
setv(cp,'C5','=DCF!B59*DCF!B53/1000',BLK,'Fixed: market cap = pitch-date ADR price x diluted shares (was a hardcoded 136.3, inconsistent with the DCF share count).')
setv(cp,'D5','=C5+Balance_Sheet!C30/1000',BLK,'Fixed: EV = market cap + net debt (Balance_Sheet!C30).')
setv(cp,'F5','=Income_Statement!G32/1000',GRN,'Fixed: was Income_Statement!G9 (gross profit), not EBITDA.')
setv(cp,'I5','=C5/(Income_Statement!G26/1000)',BLK,'P/E 2026E = market cap / 2026E net profit.')
setv(cp,'C6',821.81,BLUE,'Fixed: was 1,246.5 (a later market cap). Lilly market cap at 31-Mar-2026, Yahoo Finance key statistics.')
setv(cp,'D6',857.05,BLUE,'Fixed: was 985.4, below market cap despite Lilly having net debt. EV at 31-Mar-2026, Yahoo Finance (YCharts: 856.4bn on 23-Apr-2026).')
setv(cp,'I6',27.2,BLUE,'Fixed: was 43.0 (on the wrong market cap). ~USD 916/share (821.8bn / ~0.897bn shares) / 2026E EPS ~USD 33.7 (MarketScreener consensus 33.4-34.1).')
setv(cp,'I7',15.1,BLUE,'Fixed: was 140.7. Merck 2026 non-GAAP EPS guidance USD 5.00-5.15 includes a one-time USD 3.65/share Cidara charge; ex-charge midpoint USD 9.03 (Merck Q4 2025 release). ~USD 136/share / 9.03.')
setv(cp,'E11',45.2,BLUE,'Fixed: was 1.8. GSK 2025 turnover GBP 32.7bn, 2026 guidance +3% to +5% at CER (GSK FY2025 and Q1 2026 releases), converted at ~1.33 USD/GBP (assumption).')
setv(cp,'D17','=IFERROR(D5/D16-1,"n/a")',BLK,'Fixed: compared NVO P/E (I5) with peer EV (D16).')
setv(cp,'A19','Note: peer rows other than the cells with review comments are the original April 2026 data pull and were not re-verified. P/E (column I) is not used in the valuation; several peer P/Es are GAAP or trailing and not comparable.')
cp['A19'].font=Font(name='Arial',italic=True,size=9)
# 3 DCF price and stray row
d=wb['DCF']
setv(d,'A59','Pitch-date ADR price (USD, 07-May-2026, as presented)')
setv(d,'B59',45.76,BLUE,'Fixed: was 46.72 while the deck cover used 45.76. Set to the deck figure so model and deck agree (MarketBeat: 8-May close 46.02, +0.22 on the day, implies ~45.80 on 7-May).')
d['D59'].value='Deck cover price. AR2025 p.14 B-share close DKK 325 / 6.85 = USD 47.45 is the year-end 2025 figure, not the pitch date.'
d['A98'].value='Current ADR price (USD, 16-Dec-2026) and upside to weighted target'
d['A98'].font=Font(name='Arial',bold=True)
setv(d,'B98',39.61,BLUE,'NYSE close 16-Dec-2026 (StockAnalysis, Google Finance, Morningstar).')
d['D98'].value='=(D91-B98)/B98'; d['D98'].number_format='0.0%'
d['A99'].value='52-week range (USD)'; setv(d,'B99',35.12,BLUE,'StockAnalysis / Morningstar, as of 16-Dec-2026'); setv(d,'C99',64.16,BLUE)
d['A100'].value='Analyst consensus 12-month target (USD, 14 analysts, Hold)'; setv(d,'B100',44.75,BLUE,'StockAnalysis, 16-Dec-2026')
for a in ['A99','A100']: d[a].font=Font(name='Arial')
# 4 Variance bridge rebuilt with links
vb=wb['Variance_Bridge']
for rng in list(vb.merged_cells.ranges): vb.unmerge_cells(str(rng))
for row in vb.iter_rows(min_row=1,max_row=vb.max_row):
    for c in row: c.value=None; c.comment=None
H=Font(name='Arial',bold=True); N=Font(name='Arial')
def w(a,v,f=N,fmt=None):
    vb[a].value=v; vb[a].font=f
    if fmt: vb[a].number_format=fmt
w('A1','Variance Bridge — 2025A to 2030E, linked to the model (USD bn)',Font(name='Arial',bold=True,size=12))
w('A2','Rebuilt Dec 2026. The original bridge was hardcoded and did not reconcile (2030E revenue 78.9 vs 52.6 in Revenue_Build; 2025A margin 44.7% vs 41.4%). Every value below is a formula.',Font(name='Arial',italic=True,size=9))
w('A4','REVENUE WALK 2025A → 2030E (USD bn, base case)',H); w('B4','USD bn',H); w('C4','Pillar',H)
rows=[('2025A net sales','=Revenue_Build!F15/1000','—'),
('(+) Wegovy growth','=(Revenue_Build!K9-Revenue_Build!F9)/1000','P2/P3'),
('(+) Oral amycretin launch','=(Revenue_Build!K11-Revenue_Build!F11)/1000','P1'),
('(+) Rare disease growth','=(Revenue_Build!K14-Revenue_Build!F14)/1000','P4'),
('(+/−) Rybelsus','=(Revenue_Build!K7-Revenue_Build!F7)/1000','P1'),
('(−) Ozempic erosion','=(Revenue_Build!K6-Revenue_Build!F6)/1000','risk'),
('(−) Insulin, Victoza, Saxenda, other run-off','=((Revenue_Build!K8+Revenue_Build!K10+Revenue_Build!K12+Revenue_Build!K13)-(Revenue_Build!F8+Revenue_Build!F10+Revenue_Build!F12+Revenue_Build!F13))/1000','risk'),
('(=) 2030E net sales','=SUM(B5:B11)','—'),
('Check vs Revenue_Build!K15 (should be 0)','=B12-Revenue_Build!K15/1000','')]
for i,(a,b,c) in enumerate(rows):
    w(f'A{5+i}',a); w(f'B{5+i}',b,BLK,'0.00;(0.00);-'); w(f'C{5+i}',c)
w('A16','OPERATING MARGIN WALK 2025A → 2030E',H); w('B16','bps',H)
mrows=[('2025A operating margin (reported)','=Income_Statement!F20','0.0%'),
('(+/−) Gross margin change','=(Income_Statement!K10-Income_Statement!F10)*10000','0'),
('(+) Lower S&D % of sales','=(Income_Statement!F12-Income_Statement!K12)*10000','0'),
('(+) Lower R&D % of sales','=(Income_Statement!F14-Income_Statement!K14)*10000','0'),
('(+) Lower admin % of sales','=(Income_Statement!F16-Income_Statement!K16)*10000','0'),
('(+/−) Other operating items','=(Income_Statement!K18/Income_Statement!K5-Income_Statement!F18/Income_Statement!F5)*10000','0'),
('(=) 2030E operating margin','=B17+SUM(B18:B22)/10000','0.0%'),
('Check vs Income_Statement!K20 (should be 0)','=B23-Income_Statement!K20','0.0000')]
for i,(a,b,f) in enumerate(mrows):
    w(f'A{17+i}',a); w(f'B{17+i}',b,BLK,f)
w('A27','VALUATION SUMMARY (USD per ADR)',H)
vrows=[('Pitch-date price (7-May-2026)','=DCF!B59'),('DCF — Gordon growth','=DCF!B54'),('DCF — Exit multiple','=DCF!C54'),
('Comps — EV/EBITDA','=DCF!B88'),('Comps — EV/Sales','=DCF!B89'),('Weighted target','=DCF!D91'),('Current price (16-Dec-2026)','=DCF!B98'),('Upside to weighted target from current','=DCF!D98')]
for i,(a,b) in enumerate(vrows):
    w(f'A{28+i}',a); w(f'B{28+i}',b,GRN,'0.0%' if 'Upside' in a else '$0.00')
w('A38','PILLAR LEGEND',H)
leg=[('P1','Peptide & oral platform moat','30+ yrs of peptide API at Kalundborg; SNAC oral platform; Rybelsus, Wegovy pill and oral amycretin pipeline.'),
('P2','Post-cut guide is conservative','Pitch claim: FY26 guide too low, set-up is beat-and-raise. Outcome: guidance raised three times in 2026, to -2% to +2% at CER after Q3.'),
('P3','Duopoly with differentiated labels','CV (SELECT), renal (FLOW) and HFpEF (STEP-HFpEF) labels; persistence in CV-indicated cohorts.'),
('P4','Fortress balance sheet at a discount','2025A: 41.4% reported operating margin, USD 17.4bn operating cash flow (USD 4.1bn free cash flow after record capex). At the pitch date NVO traded at ~10.8x 2026E EV/EBITDA vs Lilly ~20.5x.')]
for i,(a,b,c) in enumerate(leg):
    w(f'A{39+i}',a,H); w(f'B{39+i}',b); w(f'D{39+i}',c)
vb.column_dimensions['A'].width=46; vb.column_dimensions['B'].width=14; vb.column_dimensions['D'].width=90
# 5 Dec 2026 update sheet
u=wb.create_sheet('Dec2026_Update')
U=[('Dec 2026 update — what happened after the May 2026 pitch',None,None),
(None,None,None),
('Item','Value','Source'),
('Pitch-date ADR price (7-May-2026)','=DCF!B59','Deck cover'),
('Current ADR price (16-Dec-2026)','=DCF!B98','StockAnalysis / Google Finance, 16-Dec-2026'),
('Price change since pitch','=B5/B4-1',''),
('Weighted target in pitch','=DCF!D91','DCF!D91'),
('Analyst consensus target','=DCF!B100','StockAnalysis, 14 analysts, Hold'),
('52-week low','=DCF!B99',''),('52-week high','=DCF!C99',''),
('2026 adjusted sales growth guidance, Feb 2026 (low)',-0.13,'AR2025 p.16'),
('2026 adjusted sales growth guidance, Feb 2026 (high)',-0.05,'AR2025 p.16'),
('2026 adjusted sales growth guidance, Nov 2026 (low)',-0.02,'Q3 2026 company announcement, 4-Nov-2026'),
('2026 adjusted sales growth guidance, Nov 2026 (high)',0.02,'Q3 2026 company announcement, 4-Nov-2026'),
('Model 2026E net sales growth (USD, base case)','=Income_Statement!G6','Income_Statement!G6 (pitch assumption, not updated)'),
('Q3 2026 net sales (DKK mm)',79195,'Q3 2026 company announcement'),
('Q3 2026 adjusted operating profit (DKK mm)',31720,'Q3 2026 company announcement'),
('Q3 2026 Wegovy pill sales (DKK mm)',5394,'Q3 2026 company announcement'),
('Forward P/E, 16-Dec-2026',12.17,'StockAnalysis')]
for i,(a,b,c) in enumerate(U):
    r=i+1
    if a: u[f'A{r}']=a; u[f'A{r}'].font=Font(name='Arial',bold=(r in (1,3)),size=12 if r==1 else 10)
    if b is not None:
        u[f'B{r}']=b; u[f'B{r}'].font=BLUE if not (isinstance(b,str) and b.startswith('=')) else GRN
    if c: u[f'C{r}']=c; u[f'C{r}'].font=Font(name='Arial',size=9,bold=(r==3))
for r in (4,5,7,8,9,10): u[f'B{r}'].number_format='$0.00'
for r in (6,11,12,13,14,15): u[f'B{r}'].number_format='0.0%'
for r in (16,17,18): u[f'B{r}'].number_format='#,##0'
u['B19'].number_format='0.0x'; u['B6'].font=BLK
u.column_dimensions['A'].width=52; u.column_dimensions['B'].width=14; u.column_dimensions['C'].width=52
u['A21']='The pitch model is kept as presented in May 2026, with the corrections noted in cell comments. 2026E assumptions were not re-forecast.'
u['A21'].font=Font(name='Arial',italic=True,size=9)
# 6 restore revenue chart (openpyxl drops existing charts on save)
rb=wb['Revenue_Build']
ch=BarChart(); ch.type='col'; ch.title='Total Product Revenue ($mm)'
ch.add_data(Reference(rb,min_col=2,max_col=11,min_row=15),from_rows=True,titles_from_data=False)
ch.set_categories(Reference(rb,min_col=2,max_col=11,min_row=4))
ch.legend=None; ch.roundedCorners=False; ch.x_axis.delete=False; ch.y_axis.delete=False
ch.title.overlay=False; ch.width=16; ch.height=8
rb.add_chart(ch,'M13')
wb.save('NVO_Financial_Model_v2.xlsx')
print('saved')
# 7 replace Excel live stock-data formulas (_FV) with their last cached values
wbv=openpyxl.load_workbook('orig.xlsx',data_only=True)
wb2=openpyxl.load_workbook('NVO_Financial_Model_v2.xlsx')
c2=wb2['Comps']; cv=wbv['Comps']
for r in range(7,14):
    for col in 'CI':
        a=f'{col}{r}'
        if not isinstance(c2[a].value,(int,float)):
            c2[a].value=round(cv[a].value,2); c2[a].font=Font(name='Arial',color='0000FF')
note(c2['C7'],'Columns C and I for peers were Excel live stock-data formulas (_FV), which do not work outside Excel 365 and pulled current, not pitch-date, values. Replaced with their last cached values; not re-verified.')
wb2.save('NVO_Financial_Model_v2.xlsx')
print('fv replaced')
