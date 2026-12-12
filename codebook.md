# Codebook: BUAN/ECON 381 Final Project

## Dataset 1 (regression): CDC PLACES County Data, 2025 release

**Source.** Centers for Disease Control and Prevention, PLACES: Local Data for Better Health, County Data (GIS Friendly Format), 2025 release. https://data.cdc.gov/d/i46a-9kgh. Downloaded 2026-12-09 as `data/raw/places_county_2025_raw.csv`, kept untouched.

**Collection method.** Model-based small-area estimates built from the Behavioral Risk Factor Surveillance System (BRFSS), a state-run telephone survey of U.S. adults. Most measures use 2023 BRFSS data; short sleep uses 2022 BRFSS data. Release notes: https://www.cdc.gov/places/current-release-notes/index.html

**One row.** One U.S. county.

**Limitation.** Values are model estimates, not direct counts. CDC's model uses shared demographic inputs for every measure, so part of the correlation between measures comes from that shared model.

### Variables (cleaned file `data/clean/places_county_clean.csv`)

| Variable | Type | Units | Definition | Raw column |
| --- | --- | --- | --- | --- |
| county_fips | ID | 5-digit code | County FIPS code | CountyFIPS |
| state | ID | 2-letter code | State abbreviation | StateAbbr |
| county | ID | text | County name | CountyName |
| obesity | Numeric, **output** | % of adults | Age-adjusted prevalence of obesity (BMI of 30 or more) | OBESITY_AdjPrev |
| inactivity | Numeric | % of adults | Age-adjusted prevalence of no leisure-time physical activity | LPA_AdjPrev |
| short_sleep | Numeric | % of adults | Age-adjusted prevalence of sleeping less than 7 hours | SLEEP_AdjPrev |
| smoking | Numeric | % of adults | Age-adjusted prevalence of current smoking | CSMOKING_AdjPrev |
| binge_drinking | Numeric | % of adults | Age-adjusted prevalence of binge drinking | BINGE_AdjPrev |
| uninsured | Numeric | % of adults 18 to 64 | Age-adjusted prevalence of no health insurance | ACCESS2_AdjPrev |
| region | Categorical | 4 levels | Census region of the county's state: Northeast, Midwest, South, West | derived from StateAbbr |

### Cleaning steps (script: `scripts/clean_places.py`)

1. Loaded the raw file: 3,143 counties, 167 columns.
2. Kept the 3 ID columns, the output, and 5 candidate inputs, using the age-adjusted prevalence of each measure. Age adjustment removes differences that come only from counties having older or younger populations.
3. Dropped 187 counties missing the output or an input: all 120 Kentucky counties and all 67 Pennsylvania counties. These two states have no estimates for these measures in this release. Short sleep, which uses 2022 data, was not missing for them.
4. Added `region` by mapping each state to its U.S. Census Bureau region. All remaining counties matched.
5. Renamed columns to the short names above and sorted by county FIPS code.
6. Result: 2,956 counties, 10 columns. Region counts: South 1,301; Midwest 1,055; West 449; Northeast 151.

### Leakage review

Excluded on purpose: diabetes, high blood pressure, high cholesterol, coronary heart disease, stroke, and similar conditions. Obesity is a cause of these, so they would predict obesity for the wrong reason. Confidence-interval columns, population counts, and geolocation were also dropped.

### First look (all 2,956 counties, before partitioning)

- Physical inactivity has the highest correlation with obesity: r = 0.746. It is the key input for segments 1 and 2.
- Smoking is close behind (r = 0.715) and is itself correlated with inactivity (r = 0.764), so the two carry overlapping information.

## Dataset 2 (classification): CMS Medicare Part D Prescribers, 2023 and 2024

**Sources.** Centers for Medicare & Medicaid Services (CMS), Office of Enterprise Data and Analytics:
- *Medicare Part D Prescribers by Provider and Drug*, data year 2024 (file `MUP_DPR_RY26_P04_V10_DY24_NPIBN.csv`, API dataset 9552739e-3d05-4c1b-8eff-ecabf391e2e5) and data year 2023 (API dataset e54db557-cd82-4e91-a0fe-61aad5865d69). https://data.cms.gov/provider-summary-by-type-of-service/medicare-part-d-prescribers
- *Medicare Part D Prescribers by Provider*, data year 2024 (file `mup_dpr_ry26_p04_v20_dy24_npi.csv`, 1,416,883 prescribers, about 790 MB). Because of GitHub's size limit, the submitted raw copy keeps only this file's rows for the 199,608 prescribers in the 2024 GLP-1 drug file (`data/raw/cms/partd_by_provider_2024_glp1_prescribers_raw.csv.gz`), untouched and with every column. The cleaning script gives an identical cleaned file from either version; only the provider-file row count in the log differs.

Pulled 2026-12-09. Only the GLP-1 rows of the drug-level files were downloaded, through the CMS data API filtered by brand name (Ozempic, Rybelsus, Wegovy, Mounjaro, Zepbound, Trulicity) and by generic name (liraglutide, which covers Victoza 2-Pak, Victoza 3-Pak and generic liraglutide). Script: `scripts/pull_cms_drug.py` (run once per data year). Raw files are kept untouched in `data/raw/cms/`.

**Collection method.** Prescription drug event (PDE) records that Medicare Part D plan sponsors submit to CMS for every filled prescription, aggregated by prescriber (National Provider Identifier, NPI). CMS drops drug rows with fewer than 11 claims for a prescriber and blanks summary counts between 1 and 10.

**One row.** One individual U.S. prescriber with Lilly or Novo Nordisk GLP-1 claims in both 2023 and 2024.

### Variables (cleaned file `data/clean/cms_glp1_prescribers_clean.csv`)

| Variable | Type | Units | Definition | Built from |
| --- | --- | --- | --- | --- |
| npi | ID | 10 digits | Prescriber's National Provider Identifier | Prscrbr_NPI |
| state | ID | 2-letter code | Prescriber's state | Prscrbr_State_Abrvtn |
| lilly_claims, novo_claims | Reference only (not inputs) | claims | 2024 claims for Lilly (Mounjaro, Zepbound, Trulicity) and Novo Nordisk (Ozempic, Rybelsus, Wegovy, Victoza) GLP-1 brands | Tot_Clms, drug-level 2024 |
| lilly_led | Binary, **output** | 0/1 | 1 if lilly_claims > novo_claims; ties coded 0 | derived |
| non_glp1_claims | Numeric | claims | Total 2024 Part D claims minus all GLP-1 claims | Tot_Clms (provider file) minus GLP-1 Tot_Clms |
| total_benes | Numeric | patients | Distinct Medicare patients with a Part D fill | Tot_Benes |
| avg_age | Numeric | years | Average patient age | Bene_Avg_Age |
| avg_risk | Numeric | score | Average patient HCC risk score | Bene_Avg_Risk_Scre |
| dual_share | Numeric | share 0-1 | Share of patients dual-eligible for Medicare and Medicaid | Bene_Dual_Cnt / (Bene_Dual_Cnt + Bene_Ndual_Cnt) |
| lilly_share_2023 | Numeric | share 0-1 | Lilly share of the prescriber's Lilly + Novo GLP-1 claims in 2023 | Tot_Clms, drug-level 2023 |
| specialty | Categorical | 4 levels | Primary care physician (Family Practice, Family Medicine, Internal Medicine, General Practice, Geriatric Medicine); NP or PA (Nurse Practitioner, Physician Assistant, Certified Clinical Nurse Specialist); Endocrinology; Other | Prscrbr_Type |

### Cleaning steps (script: `scripts/clean_cms.py`; full log: `data/clean/cms_cleaning_log.txt`)

1. 2024 drug-level GLP-1 file: 414,262 rows covering 199,608 prescribers. Claims were summed by manufacturer for each prescriber. Generic liraglutide (771 rows) counts toward total GLP-1 claims but toward neither manufacturer, because the generic is not sold under either company's brand.
2. Kept the 199,573 prescribers with at least one Lilly or Novo Nordisk GLP-1 row. A brand missing for a prescriber counts as 0 claims, because CMS drops drug rows with fewer than 11 claims.
3. 2023 drug-level file: 337,530 GLP-1 rows; 171,374 prescribers with a Lilly or Novo row. Computed each prescriber's 2023 Lilly share.
4. Kept prescribers present in both years: 149,751. Dropped 49,822 who were new to GLP-1 prescribing in 2024, because they have no prior-year share.
5. Joined the 2024 provider-level file (1,416,883 prescribers) on NPI: every remaining prescriber matched.
6. Kept individual (not organizational) U.S. prescribers: dropped 3.
7. Dropped 8,795 prescribers whose patient demographics (age, risk score or dual-eligibility counts) were suppressed by CMS.
8. Coded the output; 1,227 ties (equal Lilly and Novo claims) are coded 0, because Lilly is not leading.
9. Eligible population: 140,953 prescribers, 35.68% Lilly-led.
10. Drew a random sample of 2,000 with `pandas.DataFrame.sample(n=2000, random_state=381)` so the page stays fast in a browser. Sample: 37.40% Lilly-led; specialties: primary care 1,190, NP or PA 650, Other 81, Endocrinology 79.

### Leakage review

- The provider file's total claims includes GLP-1 claims, so it was replaced by non-GLP-1 claims.
- 2024 GLP-1 claim counts and all drug-cost fields are excluded from the inputs, because they contain or track the claims that define the output.
- The 2023 Lilly share is known before 2024 begins, so it is a legitimate input. Without it, the six profile inputs reached a cross-validated AUC of only about 0.54 in a first check (logit, 5 folds), and every model predicted Novo-led for nearly everyone at the 50% threshold.

### Notes

- Medicare covered GLP-1s mainly for type 2 diabetes in 2024, so obesity-only brands (Wegovy, Zepbound) are nearly absent; the output mostly reflects diabetes prescribing.
- No patient-level or personal information is included. Prescriber NPIs and names are public in the CMS release; this project keeps only the NPI and state.
