# Standalone OmniRoute VM preparation

These are deployment templates, not a deployed service. The Black Whole Worker
must not run this container. Keep NORMAL_AGENT_INFERENCE unset until the full
release gate in docs/omniroute-normal-agent.md passes.

## Prerequisites and release gate

- Authorized always-on Linux VM, 2 vCPU and 2–4 GB RAM (validate capacity).
- Separate persistent local filesystem mounted at /srv/omniroute/data, at least
  10 GB. Confirm it is an actual mount before starting the service. Own it by
  UID/GID 1000 and use mode 0700 after confirming the pinned image's runtime UID.
- Docker Compose, Caddy, a controlled DNS name, firewall and restricted SSH.
- Audit the upstream release notes and choose a published official image digest.
  Set OMNIROUTE_IMAGE to the full digest-qualified image reference in the
  operator's shell, never a mutable latest tag. Validate runtime UID,
  environment variables and /app/data against that exact release.
- Create /etc/omniroute/runtime.env with mode 0600 and release-required auth and
  encryption configuration. Never commit secrets. Configure dashboard
  authentication over a private SSH tunnel; do not expose the dashboard.
- Use the Caddy template on the VM, after setting OMNIROUTE_HOST to the
  controlled DNS hostname. Validate its configuration with the installed
  Caddy version before starting. Add per-key/IP rate limiting and verify TLS.
- Configure only authorized zero-cost upstream routes, restricted combo key,
  no paid fallback, no lossy compression; verify pricing and provider terms.
- Run verify-gateway.mjs using the four documented gateway settings (without
  activating the application flag). The script performs initial HTTP and
  optional streaming smoke checks only; tool calling, structured output,
  context limits, quota/failover and traffic-log checks remain mandatory.
- Configure SQLite consistent backups and test restores, reboot persistence,
  health alerts, key rotation and certificate/disk monitoring. These are not
  provisioned by these templates.
- Only after all gates pass, set the server-only Lovable secrets and run
  preview and production acceptance. Existing keys must be retained until
  acceptance; unset NORMAL_AGENT_INFERENCE to roll back.

No VM, DNS, external provider account, billing or production secret is created
by these repository files.
