# Installer (designed only for Scenario 2)

Scenario 2 is a multi-user server application (suppliers, item managers, procurement and administrators sign in to one
shared system), so the supported deployment is the Docker image (`docker compose up --build`, see `docs/runbook.md`).

A Windows installer was designed but not built for this submission. The design: bundle the Node.js 24 runtime and the
built `.output/` with Inno Setup; the launcher starts `node .output/server/index.mjs` on 127.0.0.1 and opens the browser;
the database is SQLite in `%APPDATA%\PricePortal`; a first-run page asks for the AI key, the two legacy folders (or "Use
sample data") and creates the first administrator (no default password). A release workflow would build it on a Windows
runner on a `v*` tag, as in Scenario 1.
