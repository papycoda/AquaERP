# Repository Guidelines

## Project Structure

- Backend (Django/DRF): top-level apps like `core/`, `attendance/`, `timesheets/`, `leave/`, `worklogs/`, `exceptions/`, `holidays/`, `audit/`
  - Django project config: `workops/` (settings/urls/asgi/wsgi), entrypoint: `manage.py`
  - App layout is conventional: `models.py`, `serializers.py`, `views.py`, `urls.py`, plus optional `services.py`
- Frontend (React): `frontend/`
  - Code: `frontend/src/`, static assets: `frontend/public/`

## Build, Test, and Development Commands

Backend (Python 3.12):

```powershell
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements-dev.txt
copy .env.example .env
python manage.py migrate
python manage.py runserver
```

Frontend (Node 20):

```powershell
cd frontend
npm ci
npm run dev
```

Useful checks (mirrors CI): `ruff check .`, `python manage.py check --deploy`, `python manage.py makemigrations --check --dry-run`, `bandit -r .`, `pip-audit`, `python manage.py test -v 2`, `npm run lint`, `npm run test`, `npm run build`.

## Coding Style & Naming Conventions

- Python: formatted with `ruff format` (line length 100, single quotes) and linted with `ruff check` (via `.pre-commit-config.yaml`).
  - Install hooks: `pre-commit install`; run all: `pre-commit run --all-files`.
- TypeScript/React: linted via `frontend/eslint.config.js`; keep components `PascalCase.tsx`, hooks `useX.ts`, and tests as `*.test.ts(x)`.

## Testing Guidelines

- Backend tests are Django/DRF style (e.g. `core/tests/test_*.py`). Run: `python manage.py test`.
- Frontend uses Vitest. Run from `frontend/`: `npm run test`.

## Commit & Pull Request Guidelines

- Commit messages follow a Conventional Commits-like prefix seen in history (for example `feat: ...`). Use `fix:`, `chore:`, etc. where appropriate.
- PRs should include: what changed, how to test, linked issue(s), and screenshots/GIFs for UI changes. Keep backend and frontend changes in the same PR when they must ship together.

## Security & Configuration Tips

- Do not commit secrets or local `.env` files; update `.env.example` / `frontend/.env.example` when adding config.
- Default DB is Postgres; `USE_SQLITE=True` is available for local smoke tests.
