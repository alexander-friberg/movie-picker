# 0004. Serve over HTTP on the Elastic IP (no domain)

- **Status:** Superseded by 0006
- **Date:** 2026-12-02

## Context
There is no domain name for the project. Caddy normally gets HTTPS certificates automatically, but only for a hostname or IP address that a certificate authority will issue for.

## Decision
Serve production on port 80 and staging on port 8080, with Caddy as the reverse proxy. Caddy listens on the ports rather than on one hostname, so the site answers on the Elastic IP and on the instance's public DNS name (`http://ec2-…compute.amazonaws.com`), the same way the Level 3 Nginx setup did. Trying HTTPS on the IP address is an optional task (T21).

## Alternatives considered
- A certificate for the EC2 public DNS name (`ec2-…compute.amazonaws.com`): Let's Encrypt refuses by policy to issue certificates for these hostnames.
- A Let's Encrypt certificate for the IP address itself: available since January 2026 as a short-lived (about six days) certificate. Worth trying (T21), but not required for the first version.
- Buying a domain: costs money and isn't needed for the assignment.

## Consequences
Traffic is unencrypted. The app handles no logins or personal data, and API keys stay on the server, so the risk is low, but browsers mark the site "Not secure". Adding a domain later only needs a DNS record and a hostname in the Caddyfile.
