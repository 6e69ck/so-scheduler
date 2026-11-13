# Receipts and accounting API

[stated] (2026-11-13) Receipt records contain user identity, amount, submission date, optional transaction date, and the R2 image reference. Receipt objects belong under the `receipts/` prefix.

[stated] (2026-11-13) Administrators can disapprove receipts and amend details, including reassigning the owner and changing amounts. Disapproval is an optional database flag and hides receipts from the default admin list.

[stated] (2026-11-13) Admin filters include date, amount, show-all, and a start/end date range whose missing end defaults to today. User summaries sort by outstanding reimbursement amount and fall back to account creation when no reimbursement exists.

[stated] (2026-11-13) Automatic image extraction of amount and transaction date is desirable; users must also be able to supply receipt information.

[observed] (2026-11-13) Linked features: [native receipts](../so-hub-app-v2/receipts.md) and [private R2 media](r2-media-uploads.md). Operational setup and route documentation are in [RECEIPTS.md](../../../../so-api-v2/RECEIPTS.md).
