# API Testing

These files are for the VS Code REST Client extension. Numbers are used in file name to guide you about execution order.

Recommended order:

1. Run `00-health.rest`
2. Run `01-payments.rest`
3. Run `02-orchestrator-admin.rest`
4. Run `03-metrics.rest`
5. Run `04-experiments-bandit.rest`
6. Run `05-end-to-end-smoke.rest`

Before testing:

```bash
docker compose up -d --build
docker compose exec -T payment-orchestrator node dist/database/seeds/seed.js
```

Notes:

- Protected admin routes use `X-Internal-Api-Key: dev-internal-key-change-in-prod`.
- `POST /payments` requires an `idempotency-key` header.
- Some requests depend on response variables from earlier named requests in the same `.rest` file.
- If a reused idempotency key returns an older payment, change the key or use `{{$guid}}`.
