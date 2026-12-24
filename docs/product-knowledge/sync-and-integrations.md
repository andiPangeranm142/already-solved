# Sync and integrations runbook

## Sync uses the wrong pass ID

When a customer enters a new pass ID and sync still uses the old default ID, check whether the first save was read back before sync started. The saved ID, the ID shown in settings, and the ID sent by the sync job must match. If the first entry was not persisted, save it again, read it back, and only then run sync.

Do not tell the customer to keep retrying sync while the stored ID is wrong. Verification is one sync run that reports the new pass ID and completes without falling back to the default.

## Webhook deliveries fail with 401

After a signing secret rotation, queued deliveries must be re-signed with the current secret before replay. Drain the queue before rotating, verify one delivery after rotation, and replay only events that failed signature checks.

## Duplicate Slack notifications

Check for a legacy webhook registration beside the integration webhook. Keep one registration and use a dedupe key made from the ticket id and update id.
