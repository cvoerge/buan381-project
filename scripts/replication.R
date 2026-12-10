# =============================================================================
# BUAN/ECON 381 replication script (R): GLP-1 demand and competition
#
# Reproduces every coefficient and error shown in the interactive page at its
# default settings: seed 381, 70% training share, K = 5 folds, 3 interior spline
# knots, k = 10 (regression kNN), k = 15 (classification kNN), 50% threshold.
#
# The page exports its partition (training/holdout rows and the fold of each
# training row). This script loads those files instead of re-drawing the random
# split, so the page, this script and replication.py all use identical rows.
#
# Run from the repository root:   Rscript scripts/replication.R
# Uses base R only.
#
# Conventions shared with the page and replication.py:
#   * Inputs are standardized with the mean and sample SD (n - 1) of the rows a
#     model is trained on (inside cross-validation: the fold's training rows).
#   * Regression cost C(beta) = mean squared error. Ridge adds
#     lambda * sum(beta_j^2); lasso adds lambda * sum(|beta_j|). The intercept is
#     never penalized.
#   * Classification cost for logit/probit = mean cross-entropy, same penalties.
#   * Cross-validated error = the average of the K fold errors.
#   * kNN ties in distance are broken by row order in the training set.
# =============================================================================

DATA <- file.path("data", "clean")
LAMBDAS <- c(0, 10^(-4 + 6 * (0:39) / 39))
KNN_REG_GRID <- c(1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100)
KNN_CLS_GRID <- c(1, 3, 5, 7, 9, 11, 15, 21, 31, 41, 51, 75, 101)
REG_NUM <- c("inactivity", "short_sleep", "smoking", "binge_drinking", "uninsured")
REG_REGIONS <- c("Midwest", "Northeast", "West")        # baseline: South
CLS_NUM <- c("non_glp1_claims", "total_benes", "avg_age", "avg_risk", "dual_share", "lilly_share_2023")
CLS_SPEC <- c("NP or PA", "Endocrinology", "Other")    # baseline: Primary care physician

# ----------------------------------------------------------------- helpers
std_fit <- function(F) {
  F <- as.matrix(F)
  mu <- colMeans(F); sig <- apply(F, 2, sd)            # sd() uses n - 1
  sig[sig == 0] <- 1
  list(mu = mu, sig = sig)
}
std_apply <- function(F, st) sweep(sweep(as.matrix(F), 2, st$mu, "-"), 2, st$sig, "/")
rmse <- function(yhat, y) sqrt(mean((yhat - y)^2))
soft <- function(x, t) sign(x) * max(abs(x) - t, 0)

# Minimize (1/n) sum (y - b0 - Z b)^2 + lam * sum b^2
ridge_fit <- function(Z, y, lam) {
  n <- length(y); zbar <- colMeans(Z); ybar <- mean(y)
  X <- sweep(Z, 2, zbar, "-")
  A <- crossprod(X) / n + lam * diag(ncol(Z))
  b <- solve(A, crossprod(X, y - ybar) / n)[, 1]
  list(b0 = ybar - sum(zbar * b), b = b)
}
# Minimize (1/n) sum (y - b0 - Z b)^2 + lam * sum |b| by coordinate descent
lasso_fit <- function(Z, y, lam) {
  if (lam == 0) return(ridge_fit(Z, y, 0))
  n <- nrow(Z); p <- ncol(Z); zbar <- colMeans(Z); ybar <- mean(y)
  X <- sweep(Z, 2, zbar, "-"); a <- colSums(X^2) / n
  b <- rep(0, p); r <- y - ybar - X %*% b
  for (it in 1:100000) {
    maxd <- 0
    for (j in 1:p) {
      rho <- sum(X[, j] * (r + X[, j] * b[j])) / n
      nb <- soft(rho, lam / 2) / a[j]; d <- nb - b[j]
      if (d != 0) { r <- r - X[, j] * d; b[j] <- nb }
      maxd <- max(maxd, abs(d))
    }
    if (maxd < 1e-12) break
  }
  list(b0 = ybar - sum(zbar * b), b = b)
}
predict_lin <- function(Z, f) as.vector(f$b0 + Z %*% f$b)

# Natural cubic spline basis (Hastie, Tibshirani & Friedman, eq. 5.4-5.5), without the intercept
ns_basis <- function(z, knots) {
  K <- length(knots); xK <- knots[K]
  d <- function(k) (pmax(0, z - knots[k])^3 - pmax(0, z - xK)^3) / (xK - knots[k])
  cols <- list(z); dK1 <- d(K - 1)
  for (k in 1:(K - 2)) cols[[length(cols) + 1]] <- d(k) - dK1
  do.call(cbind, cols)
}

# Indices of the kmax nearest training rows, ordered by (squared distance, row order)
knn_order <- function(Xtr, Xq, kmax) {
  ord <- vapply(seq_len(nrow(Xq)), function(i) {
    dist <- rowSums(sweep(Xtr, 2, Xq[i, ], "-")^2)
    order(dist, seq_along(dist))[1:kmax]
  }, integer(kmax))
  matrix(ord, nrow = nrow(Xq), byrow = TRUE)          # one row per query
}
knn_predict <- function(ord, ytr, k) rowMeans(matrix(ytr[ord[, 1:k, drop = FALSE]], nrow = nrow(ord)))

# ----------------------------------------------------------------- binary models
# Minimize mean cross-entropy + lam * penalty by IRLS (Newton for logit,
# Fisher scoring for probit); lasso steps are solved by coordinate descent.
bin_fit <- function(Z, y, link, penalty = "none", lam = 0) {
  n <- nrow(Z); p <- ncol(Z)
  ym <- min(max(mean(y), 1e-6), 1 - 1e-6)
  b0 <- if (link == "logit") log(ym / (1 - ym)) else qnorm(ym)
  b <- rep(0, p); if (penalty == "none") lam <- 0
  X1 <- cbind(1, Z)
  for (it in 1:500) {
    eta <- as.vector(b0 + Z %*% b)
    if (link == "logit") {
      P <- 1 / (1 + exp(-eta)); w <- pmax(P * (1 - P), 1e-12); zr <- eta + (y - P) / w
    } else {
      P <- pnorm(eta); Q <- pnorm(-eta); f <- dnorm(eta)
      w <- pmax(f * f / pmax(P * Q, 1e-300), 1e-12); zr <- eta + (y - P) / pmax(f, 1e-300)
    }
    if (penalty != "lasso" || lam == 0) {
      A <- crossprod(X1 * w, X1) / n
      A[2:(p + 1), 2:(p + 1)] <- A[2:(p + 1), 2:(p + 1)] + 2 * lam * diag(p)
      sol <- solve(A, crossprod(X1 * w, zr) / n)[, 1]
      nb0 <- sol[1]; nb <- sol[-1]
    } else {
      nb0 <- b0; nb <- b
      r <- as.vector(zr - nb0 - Z %*% nb); sw <- sum(w); a <- colSums(w * Z^2) / n
      for (cd in 1:100000) {
        d0 <- sum(w * r) / sw
        if (d0 != 0) { r <- r - d0; nb0 <- nb0 + d0 }
        md <- abs(d0)
        for (j in 1:p) {
          rho <- sum(w * Z[, j] * (r + Z[, j] * nb[j])) / n
          v <- soft(rho, lam) / a[j]; d <- v - nb[j]
          if (d != 0) { r <- r - Z[, j] * d; nb[j] <- v }
          md <- max(md, abs(d))
        }
        if (md < 1e-13) break
      }
    }
    change <- max(abs(nb0 - b0), abs(nb - b))
    b0 <- nb0; b <- nb
    if (change < 1e-10) break
  }
  list(b0 = unname(b0), b = unname(b), iters = it)
}
bin_prob <- function(Z, f, link) { eta <- as.vector(f$b0 + Z %*% f$b); if (link == "logit") 1 / (1 + exp(-eta)) else pnorm(eta) }
accuracy <- function(s, y, thr = 0.5) mean(as.integer(s >= thr) == y)
auc <- function(s, y) { r <- rank(s, ties.method = "average"); n1 <- sum(y == 1); n0 <- length(y) - n1; (sum(r[y == 1]) - n1 * (n1 + 1) / 2) / (n1 * n0) }
confusion <- function(s, y, thr = 0.5) { p <- as.integer(s >= thr); c(tp = sum(p == 1 & y == 1), fp = sum(p == 1 & y == 0), tn = sum(p == 0 & y == 0), fn = sum(p == 0 & y == 1)) }

# ----------------------------------------------------------------- designs
# Each design is fitted on training rows only and returns a feature builder for any rows.
poly_design <- function(deg, key = "inactivity") function(df) {
  x <- df[[key]]; mx <- mean(x); sx <- sd(x)
  raw <- function(d) sapply(1:deg, function(k) ((d[[key]] - mx) / sx)^k)
  st <- std_fit(matrix(raw(df), nrow = nrow(df)))
  list(Z = function(d) std_apply(matrix(raw(d), nrow = nrow(d)), st))
}
spline_design <- function(n_int, key = "inactivity") function(df) {
  x <- df[[key]]; mx <- mean(x); sx <- sd(x); zt <- (x - mx) / sx
  knots <- c(min(zt), quantile(zt, (1:n_int) / (n_int + 1), type = 7, names = FALSE), max(zt))
  raw <- function(d) ns_basis((d[[key]] - mx) / sx, knots)
  st <- std_fit(raw(df))
  list(Z = function(d) std_apply(raw(d), st), knots_raw = mx + sx * knots)
}
reg_raw <- function(d) cbind(as.matrix(d[, REG_NUM]), sapply(REG_REGIONS, function(g) as.numeric(d$region == g)))
reg_lin_design <- function(df) { st <- std_fit(reg_raw(df)); list(Z = function(d) std_apply(reg_raw(d), st)) }
reg_knn_design <- function(df) {
  st <- std_fit(df[, REG_NUM])
  list(Z = function(d) cbind(std_apply(d[, REG_NUM], st), sapply(REG_REGIONS, function(g) as.numeric(d$region == g))))
}
cls_raw <- function(d) cbind(as.matrix(d[, CLS_NUM]), sapply(CLS_SPEC, function(g) as.numeric(d$specialty == g)))
cls_lin_design <- function(df) { st <- std_fit(cls_raw(df)); list(Z = function(d) std_apply(cls_raw(d), st)) }
cls_knn_design <- function(df) {
  st <- std_fit(df[, CLS_NUM])
  list(Z = function(d) cbind(std_apply(d[, CLS_NUM], st), sapply(CLS_SPEC, function(g) as.numeric(d$specialty == g))))
}

# ----------------------------------------------------------------- data and partitions
reg <- read.csv(file.path(DATA, "places_county_clean.csv"), colClasses = c(county_fips = "character"))
cls <- read.csv(file.path(DATA, "cms_glp1_prescribers_clean.csv"), colClasses = c(npi = "character"))
pr <- read.csv(file.path(DATA, "partition_regression_seed381.csv"))
pc <- read.csv(file.path(DATA, "partition_classification_seed381.csv"))
split_part <- function(p) list(train = which(p$set == "train"), hold = which(p$set == "holdout"), fold = p$fold, K = max(p$fold, na.rm = TRUE))

vals <- list()
put <- function(k, v) vals[[k]] <<- unname(v)

# ----------------------------------------------------------------- regression task
yR <- reg$obesity
sp <- split_part(pr); trR <- sp$train; hoR <- sp$hold; foR <- sp$fold; KR <- sp$K
reg_eval <- function(design, kind, k = NULL, penalty = "none", lam = 0) {
  fp <- function(tr, te) {
    d <- design(reg[tr, ]); Ztr <- d$Z(reg[tr, ]); Zte <- d$Z(reg[te, ])
    if (kind == "knn") return(list(pred = knn_predict(knn_order(Ztr, Zte, k), yR[tr], k), d = d))
    f <- if (penalty == "lasso") lasso_fit(Ztr, yR[tr], lam) else ridge_fit(Ztr, yR[tr], if (penalty == "ridge") lam else 0)
    list(pred = predict_lin(Zte, f), f = f, d = d)
  }
  a <- fp(trR, trR); h <- fp(trR, hoR)
  cvs <- sapply(1:KR, function(f) { tr <- trR[foR[trR] != f]; te <- trR[foR[trR] == f]; rmse(fp(tr, te)$pred, yR[te]) })
  list(ins = rmse(a$pred, yR[trR]), cv = mean(cvs), hold = rmse(h$pred, yR[hoR]), f = a$f, d = a$d)
}
res <- list()
for (dg in 1:4) res[[paste0("poly", dg)]] <- reg_eval(poly_design(dg), "ols")
res$spline <- reg_eval(spline_design(3), "ols")
res$lin <- reg_eval(reg_lin_design, "ols")
res$knn <- reg_eval(reg_knn_design, "knn", k = 10)
for (m in names(res)) {
  put(paste0("reg.", m, ".ins"), res[[m]]$ins); put(paste0("reg.", m, ".cv"), res[[m]]$cv); put(paste0("reg.", m, ".hold"), res[[m]]$hold)
  if (!is.null(res[[m]]$f)) { put(paste0("reg.", m, ".b0"), res[[m]]$f$b0); for (j in seq_along(res[[m]]$f$b)) put(paste0("reg.", m, ".b", j), res[[m]]$f$b[j]) }
}
for (j in seq_along(res$spline$d$knots_raw)) put(paste0("reg.spline.knot", j - 1), res$spline$d$knots_raw[j])
opt <- which.min(sapply(1:4, function(dg) res[[paste0("poly", dg)]]$cv)); put("reg.optDeg", opt)

# Tuning: ridge and lasso for the optimal polynomial and the linear multivariate model
for (nm in c("poly", "lin")) {
  design <- if (nm == "poly") poly_design(opt) else reg_lin_design
  base <- if (nm == "poly") res[[paste0("poly", opt)]]$f$b else res$lin$f$b
  folds <- lapply(1:KR, function(f) { tr <- trR[foR[trR] != f]; te <- trR[foR[trR] == f]; d <- design(reg[tr, ]); list(Za = d$Z(reg[tr, ]), ya = yR[tr], Zb = d$Z(reg[te, ]), yb = yR[te]) })
  d <- design(reg[trR, ]); Ztr <- d$Z(reg[trR, ]); Zho <- d$Z(reg[hoR, ])
  for (pen in c("ridge", "lasso")) {
    fitf <- if (pen == "lasso") lasso_fit else ridge_fit
    cv <- sapply(LAMBDAS, function(l) mean(sapply(folds, function(fd) rmse(predict_lin(fd$Zb, fitf(fd$Za, fd$ya, l)), fd$yb))))
    fits <- lapply(LAMBDAS, function(l) fitf(Ztr, yR[trR], l))
    ho <- sapply(fits, function(f) rmse(predict_lin(Zho, f), yR[hoR]))
    bi <- which.min(cv)
    put(paste0("tune.", nm, ".", pen, ".lambda"), LAMBDAS[bi])
    put(paste0("tune.", nm, ".", pen, ".holdBefore"), ho[1]); put(paste0("tune.", nm, ".", pen, ".holdAfter"), ho[bi])
    put(paste0("tune.", nm, ".", pen, ".lambda0_maxdiff"), max(abs(fits[[1]]$b - base)))
    for (j in seq_along(fits[[bi]]$b)) put(paste0("tune.", nm, ".", pen, ".b", j), fits[[bi]]$b[j])
  }
}
sk <- lapply(1:5, function(m) reg_eval(spline_design(m), "ols")); bi <- which.min(sapply(sk, function(r) r$cv))
put("tune.spline.knots", bi); put("tune.spline.holdBefore", res$spline$hold); put("tune.spline.holdAfter", sk[[bi]]$hold)
kk <- lapply(KNN_REG_GRID, function(k) reg_eval(reg_knn_design, "knn", k = k)); bi <- which.min(sapply(kk, function(r) r$cv))
put("tune.knnReg.k", KNN_REG_GRID[bi]); put("tune.knnReg.holdBefore", res$knn$hold); put("tune.knnReg.holdAfter", kk[[bi]]$hold)

# ----------------------------------------------------------------- classification task
yC <- cls$lilly_led
sp <- split_part(pc); trC <- sp$train; hoC <- sp$hold; foC <- sp$fold; KC <- sp$K
cls_fs <- function(fam, tr, te, k = NULL, penalty = "none", lam = 0) {
  if (fam == "knn") { d <- cls_knn_design(cls[tr, ]); return(list(s = knn_predict(knn_order(d$Z(cls[tr, ]), d$Z(cls[te, ]), k), yC[tr], k))) }
  d <- cls_lin_design(cls[tr, ]); Ztr <- d$Z(cls[tr, ]); Zte <- d$Z(cls[te, ])
  if (fam == "lpm") {
    f <- if (penalty == "lasso") lasso_fit(Ztr, yC[tr], lam) else ridge_fit(Ztr, yC[tr], if (penalty == "ridge") lam else 0)
    return(list(s = predict_lin(Zte, f), f = f))
  }
  f <- bin_fit(Ztr, yC[tr], fam, if (lam > 0) penalty else "none", lam)
  list(s = bin_prob(Zte, f, fam), f = f)
}
cls_eval <- function(fam, k = NULL, penalty = "none", lam = 0) {
  a <- cls_fs(fam, trC, trC, k, penalty, lam); h <- cls_fs(fam, trC, hoC, k, penalty, lam)
  cv <- sapply(1:KC, function(f) { tr <- trC[foC[trC] != f]; te <- trC[foC[trC] == f]; s <- cls_fs(fam, tr, te, k, penalty, lam)$s; c(accuracy(s, yC[te]), auc(s, yC[te])) })
  list(accIn = accuracy(a$s, yC[trC]), aucIn = auc(a$s, yC[trC]), accCV = mean(cv[1, ]), aucCV = mean(cv[2, ]),
       accHo = accuracy(h$s, yC[hoC]), aucHo = auc(h$s, yC[hoC]), f = a$f, conf = confusion(h$s, yC[hoC]), sIn = a$s)
}
cr <- list(lpm = cls_eval("lpm"), logit = cls_eval("logit"), probit = cls_eval("probit"), knn = cls_eval("knn", k = 15))
for (m in names(cr)) {
  for (key in c("accIn", "aucIn", "accCV", "aucCV", "accHo", "aucHo")) put(paste0("cls.", m, ".", key), cr[[m]][[key]])
  for (key in names(cr[[m]]$conf)) put(paste0("cls.", m, ".", key), unname(cr[[m]]$conf[key]))
  if (!is.null(cr[[m]]$f)) { put(paste0("cls.", m, ".b0"), cr[[m]]$f$b0); for (j in seq_along(cr[[m]]$f$b)) put(paste0("cls.", m, ".b", j), cr[[m]]$f$b[j]) }
}
put("cls.lpm.outOfRangeTrain", sum(cr$lpm$sIn < 0 | cr$lpm$sIn > 1))
for (fam in c("lpm", "logit", "probit")) for (pen in c("ridge", "lasso")) {
  ev <- lapply(LAMBDAS, function(l) cls_eval(fam, penalty = pen, lam = l))
  bi <- which.max(sapply(ev, function(e) e$accCV))
  put(paste0("tune.", fam, ".", pen, ".lambda"), LAMBDAS[bi])
  put(paste0("tune.", fam, ".", pen, ".accHoBefore"), ev[[1]]$accHo); put(paste0("tune.", fam, ".", pen, ".accHoAfter"), ev[[bi]]$accHo)
  put(paste0("tune.", fam, ".", pen, ".aucHoBefore"), ev[[1]]$aucHo); put(paste0("tune.", fam, ".", pen, ".aucHoAfter"), ev[[bi]]$aucHo)
}
ek <- lapply(KNN_CLS_GRID, function(k) cls_eval("knn", k = k)); bi <- which.max(sapply(ek, function(e) e$accCV))
put("tune.knnCls.k", KNN_CLS_GRID[bi])
put("tune.knnCls.accHoBefore", cr$knn$accHo); put("tune.knnCls.accHoAfter", ek[[bi]]$accHo)
put("tune.knnCls.aucHoBefore", cr$knn$aucHo); put("tune.knnCls.aucHoAfter", ek[[bi]]$aucHo)

# ----------------------------------------------------------------- comparison with the page and with Python
v <- unlist(vals)
write.csv(data.frame(value = names(v), r = unname(v)), file.path("scripts", "values_r.csv"), row.names = FALSE)
read_json_flat <- function(path) {   # the page's values file is a flat {"name": number} object
  txt <- paste(readLines(path, warn = FALSE), collapse = "")
  m <- regmatches(txt, gregexpr('"[^"]+"\\s*:\\s*[-0-9.eE+]+', txt))[[1]]
  setNames(as.numeric(sub('.*:\\s*', '', m)), gsub('^"|"\\s*:.*$', '', m))
}
compare <- function(label, other) {
  common <- intersect(names(v), names(other))
  diff <- v[common] - other[common]
  rel <- abs(diff) / pmax(abs(other[common]), 1e-8)
  flag <- !(abs(diff) < 1e-8 | rel < 5e-4)                   # agreement to at least three significant digits
  out <- data.frame(value = common, r = signif(v[common], 8), other = signif(other[common], 8), difference = signif(diff, 3), flag = ifelse(flag, "FLAG", ""))
  names(out)[3] <- label
  print(out, row.names = FALSE)
  cat(sprintf("\n%d values compared with %s; %d differ beyond three significant digits.\n\n", length(common), label, sum(flag)))
}
if (file.exists(file.path("scripts", "values_page.json"))) compare("page", read_json_flat(file.path("scripts", "values_page.json")))
if (file.exists(file.path("scripts", "values_python.json"))) compare("python", read_json_flat(file.path("scripts", "values_python.json")))
