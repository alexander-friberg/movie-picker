# 0006. Production on movienightpicker.watch with automatic HTTPS

- **Status:** Accepted (supersedes 0004)
- **Date:** 2026-12-17

## Context

Production was served over plain HTTP on the Elastic IP (ADR 0004), so browsers marked it "Not secure". Alex bought the domain `movienightpicker.watch` at Porkbun. Caddy can get and renew Let's Encrypt certificates by itself for a real hostname.

## Decision

- **Production:** served on `https://movienightpicker.watch`. Caddy gets and renews the certificate itself, redirects HTTP on the domain to HTTPS, and redirects `www` to the bare domain.
- **The bare IP:** still answers production over plain HTTP, through a catch-all `http://` site, so `deploy.sh`'s check on the server keeps working.
- **Staging:** stays on port 8080, HTTP only, open only to Alex's IP.
- **DNS:** A records for the bare domain and `*` point to the Elastic IP. The security group opens 443/tcp.
- **HTTP/3:** off, because UDP 443 is not open.

## Alternatives considered

- Keep HTTP on the IP: the site stays "Not secure", and the problem that started this decision remains.
- A short-lived Let's Encrypt certificate for the IP address (T21): about six days per certificate, still a bare IP for testers, and Caddy's support for the `shortlived` profile was untested. The domain makes it unnecessary.
- Redirect the IP to the domain as well: then `deploy.sh` could not check production through Caddy on `http://127.0.0.1` without changes, and there would be no fallback if the certificate fails.
- Staging on its own subdomain with HTTPS: more certificates and DNS for an environment only Alex uses.

## Consequences

- Testers get a normal address with a valid certificate.
- Every production deploy now also checks DNS and the certificate from outside, through the public check on `https://movienightpicker.watch/api/health`.
- If that public check fails, nothing is rolled back: the new version and Caddyfile are already live. The next step is to check the DNS, port 443 and Caddy's logs. The on-server check that does roll production back only restores the previous app image, never an older Caddyfile.
- The `caddy_data` volume holds the certificates and must never be deleted, because Let's Encrypt limits how often a certificate is issued.
- The IP still serves the site over plain HTTP.
- The domain is registered until 2027-12-17 and must be renewed before then.
