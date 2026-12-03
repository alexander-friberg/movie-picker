# 0002. Build Docker images in CI instead of building on the server

- **Status:** Accepted
- **Date:** 2026-12-02

## Context
The course's Level 3 deployment uses Terraform and a boot script that clones the repo into `/srv` and serves it with Nginx. This project also needs separate staging and production and a way to roll back.

## Decision
Keep Level 3's base (Terraform plus a boot script), but the boot script (cloud-init) only installs Docker. GitHub Actions builds one image per commit, tags it with the commit SHA, pushes it to GHCR and deploys it over SSH. Docker Compose and Caddy run it on the server.

## Alternatives considered
- Clone and build on the server (Level 3 as-is): `next build` can run out of memory on a 1 GB instance, the server needs the full Node.js toolchain, and production would not run exactly what CI tested.
- AWS CodePipeline or Elastic Beanstalk: more AWS-specific setup and less control for a small project.

## Consequences
Staging and production run the identical image, and rolling back means starting the previous tag. The server only needs Docker. CI needs SSH access to the server, stored as GitHub Actions secrets.
