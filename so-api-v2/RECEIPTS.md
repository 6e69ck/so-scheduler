# Receipts and accounting

The native app scans receipts locally using four movable corners and a perspective transform. Only the corrected JPEG is uploaded. Existing post attachments and their access rules remain separate.

## Storage configuration

Use the private bucket configured by `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME` in the API environment; see [R2 setup](R2_SETUP.md). This feature does not create a Cloudflare bucket or credentials. Object keys are `receipts/<user-id>/<uuid>.jpg`. Never configure this prefix for public access or unconditional one-hour lifecycle deletion.

Receipts are private: the owner and active administrators can obtain a signed image URL. Post attachment read routes do not accept receipt object keys. A missing image leaves receipt metadata readable. Staged uploads expire after one hour and are deleted by an API sweep only when no receipt references them. Receipt evidence remains retained even when disapproved.

The app resizes the source to at most 2,000 pixels on its longest side and creates a corrected JPEG. Scanned uploads are limited to 20 MB. Image bytes go directly to R2 with a signed PUT; no image payload is stored in MongoDB or sent through the JSON API.

## Collections

All collections use the existing V2 Mongo connection (`dbName: v2`); V1 data is untouched.

- `receipts`: `id`, `version`, `userId`, `submittedBy`, integer `amountCents`, `currency: CAD`, server-generated ISO `submittedAt`, optional/null `transactionDate` (`YYYY-MM-DD`), `receiptDate` (transaction date or submission date for sorting/filtering), `description`, private `imageKey`, optional `disapproved`, optional `reimbursementId`, and an administrator edit audit.
- `receiptUploads`: private image key, upload owner, expected MIME and byte count, expiry, upload state, and optional analysis-attempt count. Cleanup uses a lease, rather than Mongo TTL, so metadata does not disappear before R2 deletion.
- `reimbursements`: history reader expects `id`, `userId`, integer `amountCents`, ISO `paidAt`, and optional `description`. This increment reads reimbursement records; payment recording/initiating is awaiting the product decision and is not exposed as a write operation.

Receipt ownership and submission timestamps are assigned by the server. Admins may change the assigned user, amount, transaction date, description, and disapproval flag. Submission provenance remains unchanged. Admin writes require the current numeric `version` and expected modification timestamp, use an atomic version filter, and append before/after audit details. Receipt submission retries with the same owned image key return the existing receipt.

Pending user totals sum receipts that are neither disapproved nor linked to a reimbursement. The user list includes everyone who has submitted a receipt and sorts by pending amount descending. Last reimbursement dates fall back to account creation. Currency is explicitly CAD; currency conversion is not performed.

## Routes

Every route requires an active account; administrator routes also verify the current server-side role.

| Method | Path under `/api/v2` | Behavior |
| --- | --- | --- |
| GET | `/receipts/config` | Reports storage/analysis availability, no credentials |
| POST | `/receipts/uploads` | Owner-bound signed JPEG upload ticket |
| POST | `/receipts/analyze` | Optional, consent-required vision extraction from an owned staged scan |
| POST | `/receipts` | Verify uploaded object and persist a receipt; idempotent for its image key |
| GET | `/receipts` | Owner's records, or admin `scope=all`; sort by `date`/`amount` and `order=asc/desc` |
| GET | `/receipts/users` | Admin-only outstanding totals and last reimbursement/account creation dates |
| GET | `/receipts/reimbursements` | Own reimbursement history; admin `scope=all` supported |
| GET | `/receipts/:id` | Authorized receipt metadata and temporary image URL |
| PATCH | `/receipts/:id` | Admin-only audited amendment/disapproval with optimistic concurrency |

Admin receipt lists hide disapproved records unless `showAll=true`. Optional `userId`, `start`, and `end` filters are supported. Date ranges use transaction date, falling back to submission date. Start is required for a range; an omitted end defaults to today in `TEAM_TIME_ZONE` (defaults to `America/Toronto`). Range bounds are inclusive. Lists cap at 1,000 records and report truncation so the app can ask for a narrower range.

## Optional image analysis

No analysis request is made automatically. The member explicitly selects “Read amount and date (AI)” and confirms sharing the corrected receipt with the configured service. Suggested values remain editable and require review. Manual entry works without an AI provider.

```dotenv
RECEIPT_AI_ENABLED=false
RECEIPT_AI_URL=https://api.openai.com/v1/chat/completions
RECEIPT_AI_MODEL=
RECEIPT_AI_KEY=
```

Only enable after choosing a vision-capable model and authorizing image sharing. The adapter follows the [official OpenAI image-input documentation](https://developers.openai.com/api/docs/guides/images-vision?api-mode=chat) and supports a compatible endpoint. Production endpoints must use HTTPS; localhost HTTP is allowed for a locally hosted service. Credentials remain server-side. The adapter requests JSON amount-in-cents, transaction date, and currency, returning null for uncertain or invalid values. Non-CAD amounts are not silently converted. Each staged image has a three-attempt analysis limit. An unavailable model leaves the manual workflow usable.

## Native navigation

Members have a Receipts tab with Upload and Reimbursements. Accounting opens a separate admin tab layout with Reimbursements and a Ledger placeholder, plus Users/Receipts controls immediately above that bottom bar. The top back control returns to the normal Hub. Full-screen receipt details include the scan, metadata, and administrator actions; amendment uses the same form component as submission.

## Validation

Receipt route tests use fake Mongo/storage services to exercise authorization, amount/date validation, ownership, idempotency, stale edits, audit records, disapproval, missing images, and safe cleanup. Model tests mock the provider; no receipt image is sent to an external service during tests. Perspective-transform checks validate trapezoid corner mapping and reject a singular scan. Live R2 transfer, actual model extraction, and device crop gestures require configured services/device validation.

When a development R2 bucket is configured, upload bookkeeping uses `receiptUploads_dev` to keep cleanup isolated from production. Production continues to use `receiptUploads`; receipt documents remain in `receipts`.
