# LAN access guide

Pomas can optionally let other devices on the same trusted private network use the farm workspace through a browser. LAN access is **off by default**. The Windows computer running Pomas remains the host and keeps the SQLite farm database.

## Role-specific LAN access

LAN browser sessions are intended for **Farm Worker** and **Farm Viewer** accounts. Workers can enter only permitted current-day operational information. Viewers can read farm operations, dashboards, financial summaries and reports but cannot change records. Administrator and legacy Manager sessions are rejected from remote LAN addresses while LAN mode is enabled; use the desktop application on the host for administration.

## Before enabling LAN access

- Keep the Pomas host computer and the other devices on the same trusted private Wi-Fi or wired network.
- Sign in to Pomas on the Windows host with a **Manager** or **Administrator** account. Only these roles can change the network setting.
- Use a private network you control. Do not enable this on public Wi-Fi, guest Wi-Fi, a hotel network, school network, or another network where untrusted people may connect.
- Keep the host computer awake and Pomas running while other devices need access.

LAN access uses plain HTTP on a private IPv4 address. It is not an encrypted internet service. Do not use it on an untrusted network or expose it through your router.

## Enable LAN access on the Windows host

1. Open Pomas on the Windows computer that stores the farm data.
2. Sign in as a Manager or Administrator.
3. Open **Settings → Network access**.
4. Under **Network interface**, select the active Wi-Fi or Ethernet interface that connects to the private network you want to use. The list shows the interface name and its private IPv4 address.
5. Select **Enable LAN access**.
6. Read the native Windows confirmation dialog. It warns that devices able to reach the selected computer on that network can see the Pomas sign-in page. Choose **Enable LAN access** only if the network is trusted; otherwise cancel.
7. Wait for Pomas to verify the listener and browser workspace. The setting should show **Enabled on this private network**, with a **Network address** and **Browser URL**.

Pomas publishes the URL only after the selected address is bound and the packaged browser workspace has passed its checks. If startup or verification fails, Pomas rolls back to localhost-only mode. Do not try to work around that rollback by opening a different port or binding the backend to all interfaces.

## Find and open the host URL

The host URL is displayed in **Settings → Network access → Browser URL** on the Windows host. It has this general form:

```text
http://<private-ip-address>:<port>
```

Use the exact URL displayed by Pomas. Do not guess the port or replace the address with the computer name or a public IP.

On each other device:

1. Connect to the same private Wi-Fi or wired network as the host computer. A guest Wi-Fi network may isolate devices even when it uses the same router.
2. Open a browser.
3. Enter the exact Browser URL shown on the host, including `http://` and the port.
4. Sign in using that person's own Pomas account. Do not share the host Manager's password.

The host computer must remain powered on, awake, connected to that network, and running Pomas. If the host changes Wi-Fi networks, its private IP changes, or LAN access is disabled, the old URL may stop working. Reopen **Settings → Network access** on the host and use the newly displayed URL.

## Windows Firewall prompt

When Windows first detects Pomas listening for network connections, Windows Defender Firewall may show a permission prompt.

- Allow access only for **Private networks** when this is your trusted home or farm network.
- Leave **Public networks** unchecked.
- If the network is marked Public in Windows, cancel the prompt and change the network profile only if it genuinely is a trusted private network. Do not relabel a public hotspot just to make Pomas work.
- If you previously blocked the prompt and connections fail, review Windows Defender Firewall's **Allow an app through firewall** settings. Allow the Pomas desktop application on Private networks only, if the relevant entry is available.
- Do not turn off Windows Firewall, create a broad inbound port rule, or expose the port on Public networks to troubleshoot access.

A firewall permission does not make the network trustworthy. It only controls whether Windows allows network traffic to reach the application.

## Disable LAN access

Disable access from the Windows host, not from a browser on another device:

1. Open Pomas on the host computer.
2. Sign in with a Manager or Administrator account.
3. Open **Settings → Network access**.
4. Select **Disable LAN access**.
5. Confirm the native warning.

Pomas stops the LAN listener, returns the backend to localhost-only mode, and moves the desktop session back to the local workspace. Other devices are disconnected; the old LAN URL should no longer respond. The farm database remains on the host computer and is not deleted or moved.

If the host computer is unavailable, other devices cannot disable its listener. Stop using the LAN URL and shut down or disconnect the host computer if you need to make access unavailable immediately.

## Troubleshooting

| Symptom | What to check |
|---|---|
| No network interfaces are listed | Connect the host to Wi-Fi or Ethernet, confirm it has a private IPv4 address, then refresh or reopen Network access. |
| The selected interface is no longer available | The adapter or address changed. Select a currently listed interface and enable access again. |
| Pomas returns to localhost-only mode | The exact-address bind, backend health check, or packaged browser-workspace verification failed. Keep using the local desktop workspace and check the backend log before retrying. |
| Another device cannot open the URL | Confirm both devices are on the same non-isolated network, the host is awake, Pomas is running, the displayed URL is current, and Windows Firewall allows Pomas on Private networks. |
| The URL worked before but stopped | The host may have changed networks or received a new IP address, Pomas may have been closed, or LAN access may have been disabled. Read the current URL on the host. |
| A browser can load the sign-in page but cannot sign in | Confirm the user has an active Pomas account and that the host backend is still running. Each person should sign in with their own account. |

## Security boundary and data ownership

- **Opt-in only:** Pomas binds to loopback by default. LAN mode starts only after a Manager or Administrator enables it from the desktop host and confirms the native warning.
- **One selected private interface:** Pomas binds to the selected RFC1918 IPv4 address. It does not bind to every network interface, a wildcard address, or a public address.
- **Host controls networking:** Browser users on the LAN can use Pomas according to their account permissions, but cannot enable or disable the host's LAN listener.
- **Authentication still applies:** LAN users must sign in. Use separate accounts and assign only the roles each person needs.
- **No cloud copy:** The host's local SQLite database remains the source of truth. LAN access does not upload farm data to a Pomas cloud service or create a second database on the client device.
- **HTTP is not encrypted:** Credentials and application traffic travel over the selected private network without HTTPS transport encryption. A person able to monitor that network may be able to observe traffic. Use only a trusted private network.
- **No internet exposure:** Do not configure router port forwarding, public DNS, reverse proxies, or firewall rules that expose the listener to the internet. LAN access is not designed for remote access over the public internet.
- **No change to database location:** Enabling or disabling LAN access does not change the SQLite database path or contents.

For remote access outside the trusted local network, use a separately designed and secured remote-access solution. Do not treat this LAN feature as one.

---

## Implementation and security contract

This section records the implementation constraints for maintainers. The operator instructions above are the supported usage path.

Pomas remains bound to `127.0.0.1` unless an authenticated Manager or Administrator explicitly enables LAN access from the desktop host. LAN mode binds to one selected RFC1918 IPv4 address only. Never bind to `0.0.0.0`, `::`, a public address, a loopback address, or an address that is no longer assigned to the selected adapter.

The URL shown by the host is not published until the selected-address listener passes the backend identity health check and Electron confirms that the production browser workspace is served correctly. Disabling LAN access hides the URL and returns the backend to loopback. A failed transition must fail closed and must not change the SQLite database path or contents.

### Network discovery

`app/main/network-interface.js` discovers configured RFC1918 IPv4 unicast addresses and validates a selected interface/address pair against a fresh OS interface snapshot. It rejects non-canonical IPv4 strings, public/loopback/link-local/unspecified/multicast/CGNAT addresses, invalid/non-contiguous masks, and subnet network/broadcast addresses.

Node's portable network-interface API does not report adapter operational state consistently on all supported platforms. Discovery is advisory, not proof that an address can be bound. The backend lifecycle must attempt the exact bind and treat bind/health failure as unavailable; it must never fall back to a wildcard or another adapter.

### Runtime flow

1. Pomas starts on `127.0.0.1`; no LAN interface is bound by default.
2. A signed-in MANAGER or ADMINISTRATOR opens Settings → Network access, selects a discovered RFC1918 interface, and confirms the native warning.
3. Electron revalidates the selected adapter, restarts Spring Boot on that exact IPv4 address, and waits for the process-identity health check.
4. Electron requests `/` from that address and verifies that the production React entry point and theme bootstrap are present before moving the desktop window to the same-origin browser workspace.
5. The desktop session cookie is re-scoped by Electron main process to the LAN host. The browser app and API now share the same scheme, host, and port.
6. Disable requires a fresh MANAGER session check and native confirmation. The backend returns to loopback, Electron re-scopes the session cookie to loopback, and the desktop window returns to its local renderer.

The LAN listener is plain HTTP on a private interface. Same-origin LAN session cookies remain HttpOnly, host-only, and SameSite=Lax; HTTP LAN cookies are not Secure. LAN mode requires the exact bound Host and same-origin Origin, and writes require Origin plus the existing CSRF marker. The opaque null origin is not allowed while LAN mode is enabled.

### Implementation phases

- [x] Phase 2 foundation: serialized backend restart, exact validated bind address, identity health check, loopback recovery on LAN startup failure, and unchanged database path. Host controls were added in Phase 5; manual Windows acceptance remains outstanding.
- [x] Phase 3: package the production renderer into the backend JAR as Spring static resources; the browser API client uses the current origin. The desktop host verifies the served HTML before switching the window or publishing the URL.
- [x] Phase 4 foundation: LAN mode validates the exact bound Host and same-origin Origin, requires Origin plus the existing CSRF marker for writes, and removes the opaque null origin from CORS while LAN is enabled. Same-origin LAN session cookies remain HttpOnly, host-only, and SameSite=Lax; HTTP LAN cookies are not Secure.
- [x] Phase 5 foundation: desktop IPC verifies a live MANAGER session, requires native confirmation, supports interface selection and enable/disable, transfers the desktop session cookie across the host switch, and displays the verified URL.
- [x] Phase 6 automated coverage: lifecycle, interface loss, database-byte preservation, Host/Origin/CSRF, LAN login-cookie attributes, same-origin API routing, and packaged browser assets are covered by tests and CI.
- [ ] Phase 6 manual acceptance: run the disposable-database Windows test with a second device on a trusted private network; verify login/read/write/logout, Host/Origin rejection, disable behavior, and database integrity.

Do not use this feature on a production farm until Phase 6 automated checks and disposable-Windows acceptance are complete.

### Verification

Automated:

- `npm test -- --run app/main/network-interface.test.js app/main/backend-manager.test.js`
- `npm run lint`
- `npm run build`
- `mvnw.cmd -f backend/pom.xml test -Dtest=LanHostOriginSecurityTest,SecurityAcceptanceIntegrationTest,AuthControllerCookieTest`
- `npm run backend:verify`
- `npm run package`

Manual Windows acceptance remains required: enable from a Manager session, open the URL from a second device on the same trusted Wi-Fi, verify login/read/write/logout, reject a changed Host header and cross-origin form/fetch attempts, disable access, and verify the old LAN URL stops responding while localhost desktop access and the existing database remain intact. Use a disposable database for destructive workflow tests.
