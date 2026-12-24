# Account access runbook

## Password reset email never arrives

Check the sending subdomain before asking the customer to search spam again. Password reset mail needs SPF and DKIM aligned for the exact subdomain that sends it. A provider migration that updates the main domain but not the auth subdomain causes silent drops.

Verify delivery to at least one consumer mailbox and one corporate mailbox after DNS changes. Re-send pending resets only after SPF and DKIM pass.

## Two-factor code rejected on first try

Check server clock drift. The verification window should accept the current 30-second step plus one step either side, and drift over five seconds should alert. Verification is repeated first-try logins, not one successful second code.

## Invites land in spam

Invites should send from the main aligned domain with a DMARC policy and a plain-text body that contains the link. Image-only invite mail scores badly with spam filters.
