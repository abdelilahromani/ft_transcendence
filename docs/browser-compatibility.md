# Firefox and Edge compatibility

The ft_transcendence subject's Additional Browsers minor module asks for full compatibility with **two browsers beyond Chrome**, testing and fixing every feature in both, documenting limitations, and consistent UI and UX. This document is a test plan and evidence log; adding automated tests alone does not prove the module is complete.

## Automated browser checks

[The Playwright suite](../frontend/tests/browser-compat.spec.ts) runs the same checks in Firefox and **Microsoft Edge**. It covers the narrow login layout, a direct message delivered between two signed-in clients without reload, persistence after reload, and the team chat route and persistence. It uses TeamRoom's existing Nginx HTTPS endpoint and accepts the local self-signed certificate in the test browser. It does not install browser binaries or seed the database.

1. Start the full application from the repository root with `make` and confirm `https://localhost:8443/login` opens.
2. Have two distinct, verified **test** users available. Set `E2E_EMAIL_A`, `E2E_PASSWORD_A`, `E2E_EMAIL_B`, and `E2E_PASSWORD_B` in your shell. For the team chat check, set `E2E_TEAM_ID` to a team that account A belongs to. Keep credentials out of tracked files.
3. From `frontend/`, run `npm run test:browsers`. To run one browser, use `npm run test:browsers -- --project=firefox` or `--project=edge`.

The public layout check runs without credentials. Authenticated checks report **skipped** when their required variables are absent; skipped checks are not proof of compatibility. Playwright's Firefox binary and Microsoft Edge must be available on the test machine. On a 42 cluster, install the Playwright Firefox build in `/goinfre/$USER`:

```sh
cd frontend
PLAYWRIGHT_BROWSERS_PATH="/goinfre/$USER/ms-playwright" ./node_modules/.bin/playwright install firefox
npm run test:browsers -- --project=firefox
```

The test launcher automatically uses that goinfre cache when present. `playwright install msedge` installs Edge into a system directory and is unsuitable without root access. On a rootless cluster, download the current Linux `.deb` from [Microsoft's Edge package index](https://packages.microsoft.com/repos/edge/pool/main/m/microsoft-edge-stable/), extract it with `dpkg-deb -x` into `/goinfre/$USER/ms-edge/extracted`, and run `npm run test:browsers -- --project=edge`. The launcher detects the extracted executable at `.../opt/microsoft/msedge/msedge`. On other machines, use a normal Edge installation or set `E2E_EDGE_EXECUTABLE` to its executable path. [Playwright browser documentation](https://playwright.dev/docs/browsers) explains the browser installations and their locations.

These tests create a direct conversation if necessary and save short messages in the connected database. Use test accounts and a test team.

## Manual feature pass in both browsers

Record a pass, failure, or limitation for **each** row in both Firefox and Edge. Use separate normal and private windows where two users are needed. Test desktop and approximately 390-pixel phone width.

| Flow | Firefox | Edge | What to verify |
| --- | --- | --- | --- |
| Register, verify email, log in, log out, reset password, 42 OAuth | Not yet verified | Not yet verified | Forms, cookies, redirects, and session recovery |
| Profile and avatar | Not yet verified | Not yet verified | View, edit, upload, and reload |
| Friends and invitations | Not yet verified | Not yet verified | Request, accept, reject, remove, and list updates |
| Teams and membership | Not yet verified | Not yet verified | Create, view, join or invite, roles, and removal |
| Tasks and search | Not yet verified | Not yet verified | Create, edit, delete, search, and live update in a second client |
| Direct and team chat | Not yet verified | Not yet verified | Send, receive, history, pagination, long text wrapping, and validation |
| Presence and reconnect | Not yet verified | Not yet verified | Online dots with two users, multiple tabs, disconnect, and recovery |
| Layout and navigation | Not yet verified | Not yet verified | Mobile drawer, desktop collapse, scrolling, keyboard access, and no horizontal overflow |

The current automated suite covers only part of the chat and layout rows. Run the full matrix before claiming the browser bonus. Record any browser-specific issue here with its browser, version, reproduction steps, and fix or limitation.

## Current limitations and status

- On 2026-11-27, the public 390-pixel login layout check passed in both Firefox and Microsoft Edge on the local HTTPS stack. The direct and team chat checks were skipped because test account variables were not supplied. The full browser module remains unverified.
- TeamRoom's generated certificate covers `localhost` and `127.0.0.1`. A second device using a network IP encounters an additional certificate-name mismatch. Playwright's `ignoreHTTPSErrors` only affects automated tests; it does not make the certificate trusted in users' browsers.
- 42 OAuth uses a `localhost:8443` callback in Docker Compose. Testing OAuth from another device requires an appropriate reachable callback URL; the automated suite does not exercise OAuth.
