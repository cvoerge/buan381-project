global.E = require('./engine.js'); const T = require('./tasks.js'); const fs = require('fs');
function readCsv(p, num) { const L = fs.readFileSync(p,'utf8').trim().split('\n'); const h = L[0].split(',');
  return L.slice(1).map(l => { const v = l.split(','); const o = {}; h.forEach((k,i)=> o[k] = num.includes(k) ? +v[i] : v[i]); return o; }); }
const reg = readCsv(require('path').join(__dirname, '..') + '/data/clean/places_county_clean.csv', ['obesity','inactivity','short_sleep','smoking','binge_drinking','uninsured']);
const cls = readCsv(require('path').join(__dirname, '..') + '/data/clean/cms_glp1_prescribers_clean.csv', ['lilly_led','non_glp1_claims','total_benes','avg_age','avg_risk','dual_share','lilly_share_2023']);
const cfg={knots:3,kReg:10,kCls:15};
const v = T.collectValues(reg, cls, E.partition(reg.length,381,0.7,5), E.partition(cls.length,381,0.7,5), cfg);
fs.writeFileSync(require('path').join(__dirname, '..') + '/scripts/values_page.json', JSON.stringify(v, null, 1)); console.log(Object.keys(v).length, 'values');
