-- 001: initial schema. Money is stored as TEXT holding an exact decimal (never REAL / floating point)
-- and always with its currency. Dates are ISO 'YYYY-MM-DD' (effective dates are calendar dates in
-- Malaysia time, Asia/Kuala_Lumpur); timestamps are UTC ISO 8601.

CREATE TABLE vendors (            -- from SAP LFA1 (SE16_LFA1.txt), read only
  id TEXT PRIMARY KEY,            -- SAP vendor number without leading zeros
  name TEXT NOT NULL,
  country TEXT, city TEXT,
  currency TEXT NOT NULL,
  in_sap INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE materials (          -- from SAP MARA (SE16_MARA.txt)
  id TEXT PRIMARY KEY,
  type TEXT, grp TEXT,
  description TEXT NOT NULL,
  uom TEXT,
  rounding_adj TEXT NOT NULL DEFAULT '0'   -- SAP costs with unrounded prices; see docs/costing.md
);

CREATE TABLE bom (                -- SAP_EXPORT_BOM.csv
  product TEXT NOT NULL, item_no TEXT NOT NULL, component TEXT NOT NULL,
  qty TEXT NOT NULL, uom TEXT, valid_from TEXT, source TEXT,
  PRIMARY KEY (product, component)
);

CREATE TABLE costed_bom (         -- SAP_EXPORT_COSTED_BOM.csv: today's cost in SAP
  product TEXT NOT NULL, component TEXT NOT NULL,
  qty TEXT NOT NULL, unit_cost TEXT NOT NULL, value TEXT NOT NULL, currency TEXT NOT NULL,
  costing_date TEXT, source TEXT,
  PRIMARY KEY (product, component)
);
CREATE TABLE costed_totals (product TEXT PRIMARY KEY, description TEXT, total TEXT NOT NULL,
  currency TEXT NOT NULL, costing_date TEXT, source TEXT);

CREATE TABLE sap_prices (         -- SAP_EXPORT_PRICE_CONDITIONS.csv (info records)
  vendor_id TEXT NOT NULL, material TEXT NOT NULL,
  price TEXT NOT NULL, currency TEXT NOT NULL, per TEXT NOT NULL,
  valid_from TEXT NOT NULL, valid_to TEXT NOT NULL, source TEXT,
  PRIMARY KEY (vendor_id, material, valid_from)
);

CREATE TABLE fx_rates (           -- SE16_TCURR.txt: MYR per 1 unit of currency
  currency TEXT NOT NULL, valid_from TEXT NOT NULL, myr_per_unit TEXT NOT NULL, source TEXT,
  PRIMARY KEY (currency, valid_from)
);

CREATE TABLE old_bom (            -- 'Old Product Bom' sheets: last year's frozen cost
  product TEXT NOT NULL, component TEXT NOT NULL, description TEXT,
  qty TEXT NOT NULL, unit_cost TEXT NOT NULL, ext_cost TEXT NOT NULL, source TEXT,
  PRIMARY KEY (product, component)
);
CREATE TABLE old_bom_totals (product TEXT PRIMARY KEY, total TEXT NOT NULL, costing_date TEXT,
  fx_json TEXT, source TEXT);

CREATE TABLE import_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL, finished_at TEXT, ok INTEGER NOT NULL DEFAULT 0,
  counts_json TEXT, files_json TEXT, run_by TEXT
);
CREATE TABLE import_flags (       -- things SAP does not know: flagged, never dropped
  run_id INTEGER NOT NULL REFERENCES import_runs(id),
  kind TEXT NOT NULL, detail TEXT NOT NULL
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('supplier','item_manager','procurement','admin')),
  vendor_id TEXT REFERENCES vendors(id),
  active INTEGER NOT NULL DEFAULT 1,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL,
  CHECK ((role = 'supplier') = (vendor_id IS NOT NULL))
);

CREATE TABLE submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vendor_id TEXT NOT NULL REFERENCES vendors(id),
  material TEXT NOT NULL REFERENCES materials(id),
  price TEXT NOT NULL,            -- exact decimal, for 'per' units
  currency TEXT NOT NULL,
  per INTEGER NOT NULL CHECK (per IN (1, 100, 1000)),
  effective_date TEXT NOT NULL,   -- YYYY-MM-DD, Malaysia calendar date
  reason TEXT NOT NULL CHECK (length(trim(reason)) >= 5),
  previous_price TEXT, previous_currency TEXT, previous_per INTEGER,
  change_pct TEXT,
  large_change INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
  submitted_by INTEGER NOT NULL REFERENCES users(id),
  submitted_at TEXT NOT NULL,
  decided_by INTEGER REFERENCES users(id),
  decided_at TEXT,
  decision_reason TEXT,
  exported_at TEXT
);
-- double submission guard: one open submission per supplier, item and effective date
CREATE UNIQUE INDEX one_pending ON submissions(vendor_id, material, effective_date) WHERE status = 'pending';
CREATE INDEX sub_by_vendor ON submissions(vendor_id, submitted_at);

-- Audit trail: append only. The application cannot change or delete these rows.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  user_id INTEGER, user_email TEXT,
  action TEXT NOT NULL,           -- login, login_failed, submit, approve, reject, price_change, ...
  entity TEXT, entity_id TEXT,
  old_value TEXT, new_value TEXT,
  reason TEXT,
  request_id TEXT
);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;

CREATE TABLE ai_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, user_id INTEGER, product TEXT,
  model TEXT, prompt_version TEXT, mode TEXT,
  tokens_in INTEGER, tokens_out INTEGER, latency_ms INTEGER, cost_usd TEXT,
  problems_json TEXT, request_id TEXT
);
