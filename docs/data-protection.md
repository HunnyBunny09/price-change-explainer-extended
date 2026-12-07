# Data protection (PR-17) - Personal Data Protection Act 2010 (Malaysia)

**What personal data is held:** for each account, an email address, a name and a role; for supplier accounts
also the supplier company (from SAP). Login times and actions in the audit trail. No phone numbers, addresses or
other contact details are collected: supplier contact data stays in the company's existing records.

**Limited to what is needed:** the procurement page and the AI never receive account emails or names, only the
supplier company, the submitted price, date and reason. Logs carry a user id, never passwords, keys or cookies.

**How long it is kept:** submissions and the audit trail are business records kept for 7 years (in line with
Malaysian record-keeping for accounting records), then deleted by the administrator. Accounts of people who leave
are disabled at once and kept only as long as their audit records. Backups are kept 30 days.

**PDPA points:**
- *Notice and choice:* supplier users are told at account creation what is collected and why (to process price
  submissions); the portal is used for a business relationship with the supplier company.
- *Disclosure:* data is not shared outside the company. The AI service (OpenAI) receives only item codes, supplier
  company names, prices and the reason text; no personal data. Its data-processing terms apply.
- *Security:* hashed passwords (bcrypt), role checks on every request, HTTPS in production, append-only audit trail,
  backups.
- *Retention:* as above. *Data integrity:* suppliers see and can correct their own submissions by making a new one.
- *Access:* a person may ask the administrator for the data held about them.
