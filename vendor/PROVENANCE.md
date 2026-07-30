# Vendored third-party code

Committed here rather than installed, so the published site has no runtime dependency on
a CDN and the repository has no package manager, lockfile or `node_modules`.

## chart.umd.min.js

| | |
|---|---|
Library | Chart.js |
Version | **4.4.1** (pinned) |
Source | `https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js` |
Retrieved | 2026-07-30 |
Bytes | 205,399 |
SHA-256 | `d2af8974e95271638772e9e9524db5b9a6f58d6ec2d5d781400447b4a31c681e` |
License | MIT |
Build | UMD, minified, browser-ready |

Verified on retrieval: contains a UMD wrapper, and contains no `eval`, `fetch`,
`XMLHttpRequest` or `importScripts` — so it makes no network request of its own and the
published page still talks to nothing but its own origin.

To update, replace the file, then update the version, bytes and hash above.
`tools/check-charts.mjs` asserts the file on disk still matches this hash, so an
unrecorded swap fails the checks.
