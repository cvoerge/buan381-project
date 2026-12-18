# GLP-1 Demand and Competition: Choosing a Predictive Model

BUAN / ECON 381 final project (Dr. Levkoff), Fall 2026.

**Live activity:** https://cvoerge.github.io/buan381-project/

An interactive, single-file HTML activity that teaches how to select a predictive model, using two public datasets:

| Task | Question | Data |
| --- | --- | --- |
| Regression | Predict a county's adult obesity rate (a proxy for GLP-1 demand) from physical inactivity, short sleep, smoking, binge drinking, the uninsured rate and census region | CDC PLACES County Data, 2025 release (2,956 counties) |
| Classification | Predict whether a Medicare prescriber's GLP-1 prescribing leans Eli Lilly or Novo Nordisk from their 2023 Lilly share and practice profile | CMS Medicare Part D Prescribers, 2023 and 2024 (2,000-prescriber sample) |

Every model is estimated live in the browser: polynomials of degree 1 to 4, a natural cubic regression spline, linear regression and k-nearest neighbors for the regression task; the linear probability model, logit, probit and k-nearest neighbors for the classification task. Partitioning, K-fold cross-validation, ridge and lasso regularization, and tuning all recompute when a control moves.

## Repository layout

```
index.html              the interactive activity (opens offline by double-clicking)
README.md               this file
codebook.md             data sources and every cleaning step
prompt-log.md           the AI prompts that produced the page
data/raw/               untouched downloads: the CDC PLACES file, and the CMS GLP-1 rows (gzip-compressed, .csv.gz)
data/clean/             cleaned data, cleaning logs, and the default partitions exported by the page
scripts/                cleaning, download and replication scripts
build/                  source files the page is assembled from
```

## Reproducing the numbers

The page exports its partition (Part 3 and Part 7, "Download partition"). The default partitions (seed 381, 70% training, K = 5) are already saved in `data/clean/`.

From the repository root:

```bash
python scripts/replication.py    # needs numpy, pandas, scipy
Rscript scripts/replication.R    # base R only
```

Each script reproduces every coefficient and error the page shows at its default settings, and prints a table comparing its value, the page's value (`scripts/values_page.json`, downloadable from the page) and the difference, flagging any difference beyond three significant digits. The R script also compares itself with the Python output. At the time of submission all 205 values agree across the page, Python and R.

## Rebuilding the data from scratch

```bash
python scripts/clean_places.py data/raw/places_county_2025_raw.csv data/clean/places_county_clean.csv
# (optional) re-download the GLP-1 rows; the repository already holds them as .csv.gz
python scripts/pull_cms_drug.py 2024 data/raw/cms/partd_glp1_by_provider_drug_raw.csv
python scripts/pull_cms_drug.py 2023 data/raw/cms/partd_glp1_by_provider_drug_2023_raw.csv
# the provider-level rows for every GLP-1 prescriber are stored as partd_by_provider_2024_glp1_prescribers_raw.csv.gz
python scripts/clean_cms.py data/raw/cms/partd_glp1_by_provider_drug_raw.csv.gz data/raw/cms/partd_by_provider_2024_glp1_prescribers_raw.csv.gz \
       data/raw/cms/partd_glp1_by_provider_drug_2023_raw.csv.gz data/clean/cms_glp1_prescribers_clean.csv data/clean/cms_cleaning_log.txt
python build/build.py            # reassembles index.html
```

Note: the full 2024 provider-level CMS file is about 790 MB, above GitHub's file-size limit. The repository instead stores its rows, untouched and with all columns, for the 199,608 prescribers who appear in the 2024 GLP-1 drug file (`partd_by_provider_2024_glp1_prescribers_raw.csv.gz`). Every prescriber the cleaning script can use is among them, and running the script on this extract reproduces the cleaned file byte for byte. The full file is named in the codebook.

## Data licenses

CDC PLACES data are in the public domain. CMS Medicare Part D Prescriber data are public U.S. government works. Neither contains patient-level information.

## Dataset proposal

The approved dataset proposal is in `Dataset_Proposal.pdf`.

## Part 10: investment extension (added after submission)

Part 10 connects the two studies to an equity pitch on Novo Nordisk that I co-wrote in spring 2026. It is not part of the model-selection activity, and its numbers are not covered by the replication scripts: they come from the corrected Excel model (`extension/NVO_Financial_Model_v2.xlsx`), market data as of 16 Dec 2026, and `scripts/extension_facts.py` (Medicare-wide claim shares from the raw CMS files). Daily NVO and LLY closes (May to December 2026) are from Yahoo Finance and are stored in `data/extension/nvo_extension.json`; the guidance history is from Novo's company announcements. The state map and its regression line are computed in the page from the Part 1 county data. The specialty and stickiness figures are computed in the page from the Part 5 data. Corrections to the model and deck are listed in `extension/CHANGES.md`. `data/extension/nvo_extension.json` holds the model outputs the page draws (scenarios and an Ozempic stress test, each a full LibreOffice recalculation of the workbook).
