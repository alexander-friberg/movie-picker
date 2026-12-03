# 0003. No database: the list lives in sessionStorage

- **Status:** Accepted
- **Date:** 2026-12-02

## Context
The app has no accounts, rooms or login. A list of movies only matters for one evening on one device.

## Decision
Keep the list in the browser's `sessionStorage`. The server stores nothing; `/api/pick` receives the whole list in the request.

## Alternatives considered
- SQLite in a Docker volume: only needed if results should be saved or shared by link.
- PostgreSQL or Amazon RDS: far more than this needs, and RDS uses credits.

## Consequences
The app is stateless, so there is nothing to back up or migrate, and it could run on several instances without code changes. A list is lost when the tab closes, and results can't be shared by link. SQLite can be added later if sharing becomes a feature.
