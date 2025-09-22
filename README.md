CSPRNG Minute Result API (no public folder)

- Secure crypto RNG with minute windows.
- Preview result available 35s before final lock.
- Endpoint: GET /result -> JSON with current status.

Deploy on Render:
1. Create new Web Service.
2. Start command: npm start
3. Node 16+ environment.
4. Optional env vars: DICE, SIDES, SAMPLES, PREVIEW_OFFSET