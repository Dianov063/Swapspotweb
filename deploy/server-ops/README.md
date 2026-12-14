# OVH Server Ops

LedgerHound F10 extension: see [LEDGERHOUND.md](LEDGERHOUND.md). It is opt-in;
configuration/activation is separate from preparing this source. Existing public
probes and other projects' notifications continue to use their current settings.

Read-only dashboard: https://www.swapspot.org/admin/server/ . Uses the existing
SwapSpot owner admin password/session; creates no public access to metrics.
It is a separate small service, not a new Next.js build or a database migration.

- OVH /opt/server-ops; immutable code releases/current symlink; root collector
  server-ops-collect.timer every 60 seconds. No remediation, deletion or restarts.
- Web container server-ops-web (Compose server_ops), non-root/read-only, 0.25 CPU,
  96 MiB, no public port; private server_ops_edge network shared with Caddy.
- state/history.db: 7 days minute samples; 365 days daily statistics and incident
  history. Pending notifications are durable; sent outbox receipts retained 30 days.
- Logs: /data/server-ops/<project>.log in existing Caddy data volume; 5 MiB plus
  two rolled copies per ingress project. No request object, headers, IP, query,
  cookies, message bodies or response headers. Only coarse route groups retained.
- CPU uses measured Docker counter deltas, not latency as a proxy. 100% means one
  CPU core. Memory is working set. Shared APIs/DBs remain in AppPlatform; no false
  per-tenant CPU allocation. Volume sizes are staggered and may initially be partial.
- Root disk warn 85% or <10 GiB; critical 92% or <5 GiB. Memory warn <1 GiB,
  critical <512 MiB. CPU near configured limits sustained 5 samples; memory 3.
  HTTP/API failure 2 samples; 5xx/slow warnings require meaningful traffic.
  Disk growth >1 GiB/hour and Next cache growth >256 MiB/hour require a real
  baseline. Stable reason codes suppress repeated mail; 3 good checks recover.
  Repeated volume-only traffic episodes are all recorded, with at most one new
  warning email per project per 30 minutes. Errors and resource alerts retain
  their immediate independent notification rules. Recovery mail names the closed
  code instead of repeating the original warning as if it were still happening.
- Emails to dianov063@gmail.com through the existing scoped MailHub integration
  and admin.daily_report mapping. No API key rotation or provider policy changes.
  Notification retries reuse an incident-scoped Idempotency-Key. API acceptance
  is recorded separately from recipient MX delivery/inbox placement.
- Server digest: 11:05 America/New_York, prior calendar day when available. The
  first day is explicitly partial. It is separate from the SwapSpot product report.
- Netcup /opt/server-ops-external checks the public site/API and protected collector
  heartbeat each minute. Three failures notify from its already configured local
  DKIM-signed Kumo relay, so total OVH/MailHub outage cannot suppress that warning.
  It posts sanitized status back to the dashboard; no SMTP listener/DNS/routing
  policies are changed. Ambiguous injection timeouts are not blindly retried.
  Linux request workers fork the already loaded monitor, so imports and interpreter
  teardown cannot consume each probe's five-second deadline under its 5% CPU quota.
  DNS and body reads still have a parent-enforced deadline and kill/reap boundary.
  Stage logs contain elapsed seconds and cgroup CPU throttling deltas on a timeout,
  without URLs, tokens, response bodies or complete network addresses.
- Runtime freshness uses the end of collection. The resource sample's start time
  remains unchanged for CPU deltas and history. Collection stage durations are
  stored in each snapshot and the journal; unknown-runtime mail gives a fixed
  reason code and observation age so a slow collector can be distinguished from
  an unavailable log source.
  A check has a 32-second monotonic budget inside the unchanged 40-second systemd
  limit, reserving six seconds for the return heartbeat. Each network operation
  runs in a child with a wall-clock deadline (including DNS and response reads);
  a hung child is killed and reaped. Journal events name only the fixed stage,
  DNS/header progress, duration and safe outcome; no URLs, tokens or bodies.
  A failed return POST is persisted as heartbeat_delivery_error and exits nonzero,
  rather than silently reporting success. The OVH stale-heartbeat alarm remains.
- Each public project address is also probed; an HTTP failure is detected even
  when its containers stay running. OVH alerts if the independent monitor stops
  posting for five minutes. Daily history has 30/90/365-day views and CSV export.
- Docker Compose `oneoff=True` tasks keep their resource measurements but are
  excluded from permanent service expectations. Their identity is remembered
  after `run --rm` removes the container. A normal daemon with the same identity
  restores the permanent expectation. `one_shot_services` in monitor.json may
  migrate only jobs independently confirmed from their scheduler/configuration;
  do not exclude all services with restart=no or names containing backup.
- A container must pass resource inspection before it can create a new service
  expectation. Unmanaged containers without a restart policy must be observed
  successfully twice with the same container ID; short tasks and reused random
  names do not establish a daemon. Existing confirmed expectations survive a
  failed inspection, so genuine service failures still alert.
- On-demand Buildx workers are identified by both a `buildx_buildkit_` name and
  the official `moby/buildkit` image, without Compose project ownership. Stopped
  containers are inventoried for classification and migration of old expectations;
  CPU/RAM measurements still include only running/paused containers. Stopped
  ordinary daemons remain missing; historical stopped containers are not learned
  as new requirements. Build success must be checked through the build/deploy job,
  not inferred from the worker exiting or a healthy public site.
- The two AppPlatform backup jobs are checked through their existing sanitized
  status files, with a seven-hour maximum age for the six-hour schedule. A failed,
  missing, invalid, future-dated or stale status raises `scheduled_job:<name>`.
  Container completion is not backup failure; status=ok does not constitute a
  restore drill. Original backup schedules, scripts and stored backups are untouched.

Secrets: shared/auth.json has only admin_key and watch_token (UID 1000, 0600);
shared/monitor.json has only scoped MailHub key/base, recipient and nonsecret
paths/flags (root, 0600). External shared/config.json has a health-read token and
the fixed owner recipient. Never commit, print, export to the browser or mount
the original complete SwapSpot runtime credentials into this dashboard.

## Runtime log observations and timing

`runtime_logs: {"enabled": true}` in the root-only monitor config enables fixed
TowHub and LedgerHound sensors. TowHub uses its deployed count-only CLI contract;
LedgerHound uses this release's private bounded worker against its exact current
container ID. Two sensors share an eight-second wall budget, stdout is capped,
and child process groups are killed/reaped on deadline. Only allowlisted counts,
collection time and container identity/start/coverage enter `samples.runtime_logs`
and the existing authenticated latest-snapshot API. No raw logs are saved.

Timeout, invalid/extra/duplicate JSON fields, inconsistent exit codes, byte/line
saturation, a changed container or less than five minutes of current-container
coverage mean unknown, never zero. Unknown blocks recovery of runtime incidents.
Cache-write/other recognized exception lines warn after two observations; three
complete clean observations recover using the existing incident/outbox dedupe and
delivery. Moving five-minute windows overlap and must not be summed. Invalid or
missing Actions and origin rejections remain separate counts, without an automatic
outage/security verdict. Existing HTTP/slow/traffic alerts are unchanged. Matchers
cannot recognize every exception wording or recover rotated history.

`upgrade_timing.py` dry-runs a two-field change to the existing access snippet;
`--apply` requires successful full-config validation and adapted-JSON equivalence
after removing exactly those log handlers. It takes the shared release lock and
saves exact rollback bytes. It must first pass the private exact-Caddy-image shadow.
The existing admin-off/file-based process reloads through SIGUSR1; equality of its
autosaved active JSON confirms the result without enabling an admin endpoint.
The existing request/IP/URI/header/body filters and rotation are preserved.

- `upstream_headers_ms` is Caddy's RoundTrip until upstream response headers,
  including connection/transport work for the last successful attempt. It is
  server-side upstream header latency, not a browser's DNS/TLS-inclusive TTFB.
- `proxy_inclusive_ms` includes response body copy to the client. It is **not**
  isolated upstream execution/body duration. The existing `duration` remains the
  full access interval. `timing` stores observed/unavailable counts, sums/maxima
  and slow completion after fast headers, without attributing its cause.
- Empty, missing, negative, Boolean or nonfinite timings remain unavailable.
  Historical rows and status-0/no-header cases do not receive invented zeros.
  Isolated upstream body time versus downstream write time is unavailable in the
  stock v2.11.4 placeholders; no historical latency cause is inferred.

Primary implementation: [Caddy v2.11.4 reverseproxy.go](https://github.com/caddyserver/caddy/blob/v2.11.4/modules/caddyhttp/reverseproxy/reverseproxy.go),
RoundTrip/latency assignments and finalizeResponse/body-copy duration. See also
[log_append](https://caddyserver.com/docs/caddyfile/directives/log_append).

Validate: python -m unittest discover -s deploy/server-ops -p 'test*.py';
node --check deploy/server-ops/app.js; validate full Caddy config before reload.
Synthetic tests use .invalid addresses and mocked transports. Do not manufacture
a production outage to test email; an extra real test message needs its own send
authorization. The server records submission acceptance, not mailbox placement.

Retirement: disable only server-ops-collect.timer / server-ops-external.timer and
stop only server-ops-web; remove only this dashboard's Caddy handlers/imports.
Do not turn off existing AppPlatform monitor or unrelated service timers.


## Traffic-source diagnostics (2026-12-01)

Access records add only early allowlisted HTTP method, coarse path class and
claimed user-agent class. Full URI/query, body, headers, cookies and UA are still
removed. The socket-peer address is reduced **before encoding** with Caddy's
`ip_mask 24 48`; complete IPv4/IPv6 addresses are not retained. A collector guard
rejects unmasked values. The source may be a reverse proxy, not the end client;
X-Forwarded-For is not accepted as identity. UA labels are claims, not verified
search bots or people. A /24 or /48 identifies a network, never one person.

Per interval and dashboard aggregation retains at most16 networks, with explicit
unknown/overflow counts, and existing seven-day sample retention. The table is
bounded coverage, not an exact unique-user or arbitrary top-sources estimate.
Old samples without new fields remain unavailable, not attributed to fabricated
IPs. Counted paths are `secret_probe`, `cms_probe`, `server_probe`, `account`,
`api`, `admin`, `assets`, `public_directory`, `other`; these classifications do
not by themselves prove malicious intent or successful access.

Alerts retain their existing thresholds, deduplication and delivery, adding
404/method/path/network context to future traffic_spike messages. No scan block,
mail-routing change, debug logging or raw-source retention is introduced. The
owner dashboard's authenticated state API and new traffic table expose the same
coarse aggregates. History aggregation streams rows within the existing96MiB
limit instead of loading up to seven days of richer JSON at once. Thirty-day
resource summaries still use existing daily totals; detailed sources use the
available detailed period. Daily reporting/backup/auth/data services are untouched.

Private validation must demonstrate header spoofing cannot change socket-peer,
IPv4/IPv6 masking, no request/UA/token data in access records, known classification
fixtures, unchanged response routing, and unchanged public privacy/security
headers. Use the exact installed Caddy image and compare adapted configurations
after removing only the new map/log_append/filter entries. Keep a guarded
rollback to the exact prior Caddy bytes, collector release and dashboard image.

## Bounded evidence and deployment windows (2026-12-14)

The collector saves individual 5xx evidence in the additive `http_events` table:
at most 100 events per project per interval, 5000 rows total, and 30 days. Minute
samples retain only the observed event count; details are not duplicated there.
The authenticated `/api/http-events` returns the latest 100. Events contain only
allowlisted method/path/agent classes, masked socket-peer networks and measured
timings. Unavailable latency is null. IDs deduplicate inode/offset/timestamp and
are not application trace IDs. Container/image IDs are observations at collection
time, not proof of the specific upstream that served an earlier request. Rotated
historical logs cannot be reconstructed by this feature.

Docker `/system/df` and three fixed release-directory sizes are measured at most
once per 15 minutes, with a four-second Docker timeout and one second per `du`.
Failure preserves the previous measurement, marks it unavailable and reports its
age. Category deltas are between these measurements, not necessarily the alert
window. Shared layers prevent summing categories into reclaimable disk space.
Slow alerts include observed headers versus complete-transfer timings without
claiming isolated application rendering time.

A validated new runtime container remains unknown until its full five-minute
window exists. Its unknown alert waits six bad collector ticks instead of two;
continuous replacements still alert. Existing runtime incidents cannot recover
on partial data, and errors actually observed in a partial window still alert.
Invalid clocks, missing counters and other collection failures retain the normal
two-tick alert. HTTP, unhealthy-container and OOM protections are unchanged.

Run all Python tests and both JavaScript syntax checks locally, then validate the
collector under its actual 15% CPU/192MiB/55-second limits against copied state,
without transition/delivery. Test authenticated seven-day history and events in
a private dashboard at 0.25 CPU/96MiB before replacing the production dashboard.
Rollback restores the exact previous collector symlink and dashboard image;
preserve history/outbox and the backward-compatible event table. No Caddy,
external watchdog, recipient or mail credential change is required.
