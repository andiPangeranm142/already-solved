# Checkout and payments runbook

## Checkout button does nothing on Safari

Safari blocks third-party cookies by default. When checkout runs in a payment iframe, the iframe can lose its session silently and the click handler never fires. The same checkout usually works in Chrome and Firefox.

Check the session cookie first. Cross-site session cookies need SameSite=None and Secure. If the iframe session is still missing, open checkout in a full-page redirect instead of leaving the customer on a dead button. Verify on Safari for macOS and iOS with third-party cookies blocked.

## Payment iframe session missing

Do not ask the customer to disable browser privacy settings. Preserve the cart, move to the full-page checkout, and return to the order confirmation after payment. Record whether the fallback was used so support can separate browser policy from payment failure.

## Invoice tax display

Reverse-charge invoices must show the reverse-charge note and the net total. Rendering reverse charge as a 0 percent tax line is a display defect, even when the ledger total is correct.
