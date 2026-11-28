# PulseWatch Monitoring Platform

A FastAPI service monitor with a responsive dashboard, searchable endpoints, status filters, manual checks, and an accessible SVG history chart.

![Interface preview with sample data](dashboard-preview.svg)

## Run

From this project directory:

```powershell
py -m pip install -r requirements.txt
py -m uvicorn app.main:app --reload --port 8000
```

Open http://127.0.0.1:8000 for real monitoring or http://127.0.0.1:8000/?demo=1 for the labelled sample-data demo. Demo changes stay in browser storage and never alter the monitoring database.

## Behavior

- Add HTTP/HTTPS endpoints, inspect individual histories, run an immediate check, or remove monitors and their check history.
- Scheduled checks run every 30 seconds. Existing monitors are rescheduled on startup.
- The dashboard refreshes every 10 seconds, preserves the selected service, and shows failures without clearing the last successful view.
- History returns the latest 120 checks by default, in chronological order. Timeouts appear as gaps rather than zero latency.
- Timestamps for new checks use UTC ISO 8601. The existing database schema is retained.
- `PULSEWATCH_DATABASE_URL` can override the SQLite database location. The default is `pulsewatch.db` in the project root.
- REST API documentation is available at `/docs`.

## Tests

```powershell
py -m pip install -r requirements-dev.txt
py test_app.py
```

Tests use temporary databases and mocked HTTP responses. They cover restart scheduling, validation, duplicate URLs, manual checks, history cleanup, missing records, and static assets.

The portfolio includes a static copy of the sample-data demo; it does not run the Python scheduler.
