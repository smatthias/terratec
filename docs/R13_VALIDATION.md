# R13 platform acceptance

The established baseline is Ubuntu 22.04 x64 with Node 22. Foundation CI
[47674614573](https://github.com/smatthias/terratec/actions/runs/47674614573)
passed the package checks for commit `8391ef8`. The current checkout was also
tested locally as a Debian 13 x64 candidate with Node 24.22.3 and Chromium
158.0.8127.0. Debian remains a tested candidate outside the v1 support matrix.

| Check | Local result |
| --- | --- |
| Production build and bundle budgets | Passed |
| Standalone archive verification and fresh extraction | Passed |
| Native geometry and packaged browser editing, export, persistence, and restart | Passed |
| Replacement installation and offline backup recovery | Passed |
| Stripe sandbox CLI offline preview from the extracted archive | Passed |

The browser check used archive SHA-256
`046a45fab6ac0a89d327e7f8c7880a7431c24c35e550c63f42627c055607d819`.
The package smoke and packaged browser suite record results in
`test-results/package-recovery.json` and `test-results/package-browser.json`.


## Accepted platform

R13 is accepted for Ubuntu 22.04 Linux x64 with Node 22 at fixed TerraTec
commit `ec30b165d66365e9a0f16a535c37a9661191073`. Both
[Foundation](https://github.com/smatthias/terratec/actions/runs/47704183866)
and [Container](https://github.com/smatthias/terratec/actions/runs/47704183841)
passed. Foundation completed the native build, archive packaging, extracted
installation and recovery tests, and packaged browser verification. The
[Linux release artifact](https://github.com/smatthias/terratec/actions/runs/47704183866/artifacts/16010662229)
and [workspace evidence](https://github.com/smatthias/terratec/actions/runs/47704183866/artifacts/16010664001)
are retained for that run.

R17 reruns these checks on the integrated release source, including subsequent
packaging changes. The Debian results above are for a separate local build.
