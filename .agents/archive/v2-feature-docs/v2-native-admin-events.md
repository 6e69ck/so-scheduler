# Native administrator event controls

Status: implemented for event-centric administration.

Dependencies: [Native Event details](v2-native-event-details.md), [Admin publishing](v2-admin-publishing.md), [V1-compatible show schema](v2-show-schema.md), [Event financial records](v2-event-financials.md).

Approved admins see circular bottom-right creation buttons on Home and Events. Home creates Info or Event posts. Events creates a standalone Event with title, description, time/location/capacity and an optional separate Home post. Members do not receive these controls; the API also enforces admin permissions.

Admin Event details support editing associated legacy Show schedule, title, client/company/contact, billing, status, sales associate, private notes, gear, staff, required people, price/surcharges, event number, linked show ID, and publishing metadata. Standalone Event details support their own public fields/visibility. Admins can publish a Home event post, delete an event with confirmation, and view past shows using the compact Events past toggle. Deleting a Hub Event also removes its linked Event posts and their notifications; it preserves the scheduling Show and its financial records.

The financial panel shows contract/base, surcharge total, revenue paid, and remaining balance; it supports signed transaction add/edit/delete and deposit/balance/custom invoice creation with open/share links. All operations use Bearer API requests. Existing source IDs, invoices, and linked financial records remain compatible.

Toronto date parsing is shared across event creation/post composition/editing; invalid dates and nonexistent DST times are rejected before ISO conversion. The details interface follows the [compact native design rules](v2-native-design.md); circular creation buttons are explicitly requested exceptions to the small-radius rule.

This does not replace the entire standalone admin portal or its unrelated settings pages. Native push dispatch, account claiming, and a full v1-to-v2 cutover remain separate work. Existing v1 production screens and data stay operational.
