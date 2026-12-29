# Missing module integration plan

This change registers read-only route foundations for Advertising, Finance, Notifications and Support. Existing Galaxy authentication and navigation remain unchanged. Routes require matching session permissions and must also be authorised by the backend before data access.

## Required implementation before enabling actions

- Advertising: authorised campaign and creative APIs, approval state transitions, budgets and verified performance metrics.
- Finance: payment provider integration, verified webhooks, reconciliation, idempotency and independent refund approval.
- Notifications: consent checks, templates, scheduling, delivery provider and delivery logs.
- Support: ticket persistence, assignments, conversations, escalation and audit history.

Do not populate financial figures with mock values in production. Do not connect these pages to public APIs or expose payment mutations without backend access control. Test using staging accounts before deployment.
