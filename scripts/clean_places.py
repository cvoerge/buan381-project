"""Clean CDC PLACES 2025 county file for the BUAN/ECON 381 regression task."""
import sys, pandas as pd
raw_path, out_path = sys.argv[1], sys.argv[2]
d = pd.read_csv(raw_path)
log = [f"Raw file: {len(d)} rows, {d.shape[1]} columns"]
region = {**{s:'Northeast' for s in 'CT ME MA NH RI VT NJ NY PA'.split()},
          **{s:'Midwest' for s in 'IL IN MI OH WI IA KS MN MO NE ND SD'.split()},
          **{s:'South' for s in 'DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX'.split()},
          **{s:'West' for s in 'AZ CO ID MT NV NM UT WY AK CA HI OR WA'.split()}}
keep = {'CountyFIPS':'county_fips','StateAbbr':'state','CountyName':'county',
        'OBESITY_AdjPrev':'obesity','LPA_AdjPrev':'inactivity','SLEEP_AdjPrev':'short_sleep',
        'CSMOKING_AdjPrev':'smoking','BINGE_AdjPrev':'binge_drinking','ACCESS2_AdjPrev':'uninsured'}
d = d[list(keep)].rename(columns=keep)
miss = d[d.obesity.isna() | d.inactivity.isna() | d.smoking.isna() | d.binge_drinking.isna() | d.uninsured.isna()]
log.append(f"Dropped {len(miss)} counties missing one or more measures; by state: {miss.state.value_counts().to_dict()}")
d = d.drop(miss.index)
d['region'] = d.state.map(region)
unm = d.region.isna().sum()
log.append(f"Counties with no census region match: {unm}")
d = d.dropna(subset=['region']).sort_values('county_fips').reset_index(drop=True)
d['county_fips'] = d.county_fips.astype(int).astype(str).str.zfill(5)
d.to_csv(out_path, index=False)
log.append(f"Clean file: {len(d)} rows, {d.shape[1]} columns")
log.append("Region counts: " + str(d.region.value_counts().to_dict()))
print("\n".join(log))
