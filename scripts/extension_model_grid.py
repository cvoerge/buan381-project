# Part 10 helper, as run in the build workspace (paths are that workspace's; adjust before rerunning). Needs LibreOffice for recalculation.
import openpyxl, subprocess, json, shutil, os
RC='/root/.claude/skills/synced/b63dab9f-b2eb-494f-bee4-7e9557e29134_2f22a3ff-cef3-47a5-b2a4-40fe89de78ed/xlsx/scripts/recalc.py'
base=openpyxl.load_workbook('NVO_Financial_Model_v2.xlsx')
orig_g=[base['Revenue_Build'].cell(18,c).value for c in range(7,12)]
def run(scen,delta):
    wb=openpyxl.load_workbook('NVO_Financial_Model_v2.xlsx')
    rb=wb['Revenue_Build']; rb['E1']=scen
    for i,c in enumerate(range(7,12)): rb.cell(18,c).value=orig_g[i]+delta
    fn=f'/tmp/g_{scen}_{delta}.xlsx'; wb.save(fn)
    subprocess.run(['python3',RC,fn,'120'],capture_output=True)
    v=openpyxl.load_workbook(fn,data_only=True)
    r=v['Revenue_Build']; d=v['DCF']; s=v['Income_Statement']
    prods=[r.cell(row,1).value for row in range(6,15)]
    rev={prods[i]:[r.cell(6+i,c).value for c in range(2,12)] for i in range(9)}
    return dict(rev=rev,gordon=d['B54'].value,exit=d['C54'].value,evebitda=d['B88'].value,evsales=d['B89'].value,weighted=d['D91'].value,
                eps=[s.cell(30,c).value for c in range(2,12)],ebitm=[s.cell(20,c).value for c in range(2,12)],sens_g=[[d.cell(r,c).value for c in range(2,7)] for r in range(67,72)],
                sens_x=[[d.cell(r,c).value for c in range(2,7)] for r in range(77,82)])
out={}
for scen in ['Base','Bull','Bear']: out[scen]=run(scen,0)
out['ozempic']={}
for dl in [-0.10,-0.05,0.0,0.05,0.10,0.15]:
    out['ozempic'][str(dl)]=run('Base',dl)
json.dump(out,open('grid.json','w'))
for k in ['Base','Bull','Bear']: print(k, round(out[k]['weighted'],2), round(out[k]['gordon'],2), round(out[k]['exit'],2), round(sum(x[-1] for x in out[k]['rev'].values())/1000,2))
for k,v in out['ozempic'].items(): print('oz',k, round(v['weighted'],2), round(v['rev']['Ozempic'][-1]/1000,2))
