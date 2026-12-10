// Writes the default partitions in exactly the format of the page's "Download partition" buttons.
global.E = require('./engine.js'); const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
function ids(file, col) { const L = fs.readFileSync(path.join(root, file), 'utf8').trim().split('\n'); const i = L[0].split(',').indexOf(col); return L.slice(1).map(l => l.split(',')[i]); }
function write(file, idName, idv, part) {
  let s = 'row,' + idName + ',set,fold\n';
  idv.forEach((id, i) => { s += (i + 1) + ',' + id + ',' + (part.fold[i] >= 0 ? 'train' : 'holdout') + ',' + (part.fold[i] >= 0 ? part.fold[i] + 1 : '') + '\n'; });
  fs.writeFileSync(path.join(root, file), s);
}
const rid = ids('data/clean/places_county_clean.csv', 'county_fips'), cid = ids('data/clean/cms_glp1_prescribers_clean.csv', 'npi');
write('data/clean/partition_regression_seed381.csv', 'county_fips', rid, E.partition(rid.length, 381, 0.7, 5));
write('data/clean/partition_classification_seed381.csv', 'npi', cid, E.partition(cid.length, 381, 0.7, 5));
console.log('ok', rid.length, cid.length);
