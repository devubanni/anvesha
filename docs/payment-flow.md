# Payment flow

Payment tables are separate from profile and authentication data. They store amount/currency, provider reference, status, and reconciliation metadata; they never store card number, CVV, bank passwords, or raw payment credentials.

The intended lifecycle is provider authorization, participation confirmation, activity start/completion, then provider capture/release or refund according to the configured cancellation policy. Disputes and partial refunds require provider-specific policy and jurisdiction review.

The current `PaymentService` is an unconfigured boundary that throws an explicit error. No payment API route or real authorization/capture/payout is exposed, and the demo wallet rows are sample UI only. Configure a supported regional provider, webhook signature verification, idempotency, ledger reconciliation, cancellation/refund policy, and dispute operations before collecting funds.
