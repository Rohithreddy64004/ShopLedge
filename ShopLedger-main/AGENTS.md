# Repository Guidelines

## Project Structure & Module Organization
- `server.js` starts the Express app and mounts the API routers in `routes/`.
- `lib/` contains order, pricing, tax, coupon, inventory, ledger, invoice, report, date, and JSON-store logic.
- `public/` holds the browser UI (`index.html`, `js/app.js`, and `css/style.css`); `data/db.json` is the file-backed business store.
- `test/` contains automated tests. `docs/` holds repository documentation and diagrams.

## Build, Test, and Development
- `npm install` installs the dependencies declared in `package.json`. There is currently no lockfile.
- `npm start` runs `node server.js` on port 3000. In PowerShell, set another port with `$env:PORT=3001; npm start`.
- Run tests with `node --test`. The current `npm test` script is a placeholder that exits with an error; there is no separate build script.

## Coding Style & Naming
Use the existing CommonJS module pattern (`require` and `module.exports`), two-space indentation, semicolons, single quotes, and `camelCase` names. Match surrounding code when editing legacy modules. Keep pricing and GST calculations in shared library functions rather than duplicating them in routes or invoice rendering.

## Testing Guidelines
Write tests in `test/*.test.js` with Node's built-in `node:test` and `node:assert/strict`. Use in-memory fixtures for orders and never read or write `data/db.json` from tests. Keep test names descriptive; use `CURRENT BEHAVIOUR:` for characterization cases and `FIX EXPECTATION:` for regression expectations.

## Commits & Pull Requests
This ZIP-extracted checkout has no Git metadata, so no commit convention can be inferred. Use a short imperative commit subject, such as `Align invoice totals with checkout`. Pull requests should explain the behavior change, reference the related ticket, include the test command and result, and add screenshots when changing the browser UI or printed invoice.

## Configuration & Data Safety
`PORT` can be supplied through the environment. `config.js` contains shop settings and an admin key; keep deployment secrets out of source control. Treat `data/db.json` as persistent business data: back it up before manual changes and keep tests isolated from it.