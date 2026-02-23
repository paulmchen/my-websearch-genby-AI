# Design Document — WebSearch Application

**Version:** 1.0
**Date:** 2026-02-23
**Stack:** Node.js · Express · Google Custom Search JSON API · Vanilla JS

---

## Table of Contents

1. [Overview](#1-overview)
2. [Goals and Non-Goals](#2-goals-and-non-goals)
3. [Architecture](#3-architecture)
4. [Technology Stack](#4-technology-stack)
5. [Project Structure](#5-project-structure)
6. [Component Design](#6-component-design)
   - 6.1 [server.js — Application Entry Point](#61-serverjs--application-entry-point)
   - 6.2 [routes/search.js — Request Handling](#62-routessearchjs--request-handling)
   - 6.3 [services/searchService.js — Search Logic](#63-servicessearchservicejs--search-logic)
   - 6.4 [public/index.html — View Structure](#64-publicindexhtml--view-structure)
   - 6.5 [public/style.css — Styling](#65-publicstylecss--styling)
   - 6.6 [public/script.js — Client Logic](#66-publicscriptjs--client-logic)
7. [API Reference](#7-api-reference)
8. [Configuration](#8-configuration)
9. [Error Handling Strategy](#9-error-handling-strategy)
10. [Testing Strategy](#10-testing-strategy)
    - 10.1 [Unit tests — searchService.test.js](#101-unit-tests--searchservicetestjs)
    - 10.2 [Integration tests — search.route.test.js](#102-integration-tests--searchroutetestjs)
    - 10.3 [Coverage Targets](#103-coverage-targets)
11. [Security Considerations](#11-security-considerations)
12. [Constraints and Known Limitations](#12-constraints-and-known-limitations)
13. [Potential Future Enhancements](#13-potential-future-enhancements)

---

## 1. Overview

WebSearch is a lightweight, server-rendered single-page web application that exposes a Google-like search interface to end users. A user types a query into a search box, the request is forwarded by the Node.js backend to the Google Custom Search JSON API, and the results are rendered in the browser without a full page reload.

The application is intentionally minimal — no front-end framework, no database, no session state — making it easy to deploy, audit, and extend.

---

## 2. Goals and Non-Goals

### Goals
- Provide a familiar, responsive search UI modelled on Google Search.
- Keep the Google API key server-side; never expose it to the browser.
- Return clear, actionable error messages for every known failure mode.
- Achieve high unit test coverage across the backend layers.
- Support browser history navigation (back/forward) without full reloads.

### Non-Goals
- Caching of search results.
- User authentication or personalisation.
- Support for search verticals (images, news, video).
- Server-side rendering of results HTML (results are rendered client-side via JavaScript).

---

## 3. Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Browser                              │
│                                                             │
│   index.html  ──loads──►  style.css                        │
│       │                   script.js                         │
│       │                       │                             │
│       │         fetch()       │  History API                │
│       └───────────────────────┘                             │
└──────────────────────┬──────────────────────────────────────┘
                       │  HTTP  GET /api/search?q=&page=
                       ▼
┌──────────────────────────────────────────────────────────────┐
│                  Node.js / Express Server                    │
│                                                             │
│   server.js                                                 │
│   ├── express.static  →  serves public/                     │
│   └── /api  →  routes/search.js                             │
│                    │                                        │
│                    ▼                                        │
│            services/searchService.js                        │
│                    │  axios.get()                           │
└────────────────────┼────────────────────────────────────────┘
                     │  HTTPS
                     ▼
         Google Custom Search JSON API
         https://www.googleapis.com/customsearch/v1
```

The backend acts as a **proxy with validation** — it authenticates to Google using server-held credentials and returns a normalised JSON payload to the browser, hiding all API key details from the client.

---

## 4. Technology Stack

| Concern            | Choice             | Version  | Reason                                      |
|--------------------|--------------------|----------|---------------------------------------------|
| Runtime            | Node.js            | ≥ 18     | Non-blocking I/O suited to proxy workloads  |
| Web framework      | Express            | ^4.18    | Minimal, well-documented HTTP layer         |
| HTTP client        | axios              | ^1.6     | Promise-based, clean timeout & error model  |
| Environment config | dotenv             | ^16.3    | Standard `.env` file loading                |
| Search provider    | Google Custom Search JSON API | — | Reliable, paginated web search results  |
| Test runner        | Jest               | ^29.7    | Built-in mocking, coverage, async support   |
| HTTP test client   | supertest          | ^7.2     | Integration testing of Express routes       |
| Frontend           | Vanilla HTML/CSS/JS | —       | Zero build step; no framework dependency    |

---

## 5. Project Structure

```
mytest/
├── server.js                   # Express application entry point
├── package.json                # Dependencies and npm scripts
├── .env.example                # Credentials template (committed)
├── .env                        # Actual credentials (never committed)
│
├── routes/
│   └── search.js               # GET /api/search — input validation & error mapping
│
├── services/
│   └── searchService.js        # Google API call — business logic layer
│
├── public/                     # Static files served directly by Express
│   ├── index.html              # Single HTML file; two logical views (home, results)
│   ├── style.css               # All styles; no external CSS framework
│   └── script.js               # All client-side logic
│
└── tests/
    ├── searchService.test.js   # Unit tests for the service layer
    └── search.route.test.js    # Integration tests for the route + server
```

---

## 6. Component Design

### 6.1 server.js — Application Entry Point

Responsibilities:
- Loads environment variables via `dotenv`.
- Mounts the static file middleware pointing at `public/`.
- Mounts the search router at `/api`.
- Registers a catch-all 404 handler and a global error handler.
- Conditionally starts the HTTP listener only when run directly (`require.main === module`), allowing the module to be imported by tests without binding a port.

Key decisions:
- The app is exported as `module.exports = app` to enable supertest to import it cleanly.
- `PORT` defaults to `3000` and is overridable via environment variable.

### 6.2 routes/search.js — Request Handling

Responsibilities:
- Validates the `q` (query) and `page` query parameters before any async work.
- Delegates to `searchService.search()`.
- Maps internal error codes and upstream HTTP statuses to appropriate client-facing responses.

Validation rules:

| Parameter | Rule                          | Response on failure |
|-----------|-------------------------------|---------------------|
| `q`       | Required, non-empty after trim | 400                |
| `page`    | Integer 1–10, defaults to 1   | 400                 |

Error mapping:

| Condition                        | HTTP Status | Notes                                      |
|----------------------------------|-------------|--------------------------------------------|
| `MISSING_CREDENTIALS`            | 503         | API key or CX not configured               |
| Upstream 403                     | 403         | Forwards Google's `error.message` if present |
| Upstream 429                     | 429         | Daily quota exceeded                       |
| All other errors                 | 500         | Generic message; detail logged server-side |

Page parsing uses an explicit `undefined`-check (`req.query.page !== undefined ? parseInt(...) : 1`) to correctly reject `page=0`, since `parseInt('0') || 1` would silently coerce zero to one.

### 6.3 services/searchService.js — Search Logic

Responsibilities:
- Guards against missing credentials before making any network call.
- Calculates the correct `start` offset for Google's 1-based pagination: `start = (page - 1) * 10 + 1`.
- Calls the Google Custom Search JSON API with a 10-second timeout.
- Normalises the Google response into a stable internal shape, providing safe defaults for every optional field.

Input validation:
- Throws `INVALID_QUERY` for empty, whitespace-only, null, or non-string input.
- Throws `MISSING_CREDENTIALS` when `GOOGLE_API_KEY` or `GOOGLE_CX` are absent.

Response normalisation — each result item is mapped to:

```json
{
  "title":       "string  ('' if absent)",
  "link":        "string  ('' if absent)",
  "displayLink": "string  ('' if absent)",
  "snippet":     "string  ('' if absent)",
  "thumbnail":   "string | null"
}
```

The top-level response shape is:

```json
{
  "query":        "string",
  "page":         "number",
  "totalResults": "number",
  "searchTime":   "number (seconds)",
  "results":      "array"
}
```

### 6.4 public/index.html — View Structure

The single HTML file contains two mutually exclusive `<div>` views toggled by the `hidden` CSS class (backed by `display: none !important`):

| View          | ID              | Visible when              |
|---------------|-----------------|---------------------------|
| Home / landing | `#home-page`   | No query in URL or on load |
| Results        | `#results-page` | After a search is run      |

A fixed loading overlay (`#loading`) with a CSS spinner covers the viewport during in-flight requests.

### 6.5 public/style.css — Styling

- **Reset:** Universal `box-sizing: border-box`, zero margin/padding.
- **Logo:** CSS `background-clip: text` gradient (blue → red → yellow → green) matching Google's four-colour scheme.
- **Search input:** Pill-shaped (`border-radius: 24px`) with hover/focus shadow transition.
- **Results header:** `position: sticky; top: 0` so it stays visible while scrolling.
- **Result cards:** Flex row layout with optional 72×72px thumbnail, green display URL, blue title link, and grey snippet — consistent with standard search result conventions.
- **Pagination:** Numbered page buttons, ±7 pages shown around current, Prev/Next disabled at boundaries.
- **Responsive breakpoint:** At ≤600px the logo scales down and padding tightens.

### 6.6 public/script.js — Client Logic

**State variables** (module-level):

| Variable       | Purpose                              |
|----------------|--------------------------------------|
| `currentQuery` | Last executed search string          |
| `currentPage`  | Current result page number (1–10)    |
| `totalResults` | Total result count from last response |

**Key functions:**

| Function          | Description                                                    |
|-------------------|----------------------------------------------------------------|
| `doSearch()`      | Reads the active input, resets page to 1, calls `fetchResults` |
| `doLucky()`       | Calls `fetchResults` with a callback that redirects to result[0].link |
| `goHome()`        | Hides results, shows home, pushes `/` to history              |
| `fetchResults()`  | Calls `GET /api/search`, shows/hides spinner, delegates to render |
| `showResultsPage()` | Switches view, populates meta, renders result cards and pagination |
| `renderResult()`  | Returns an HTML string for one result item (uses `escapeHtml`) |
| `renderPagination()` | Builds Prev/numbered/Next buttons; limits to 10 pages      |
| `goToPage()`      | Changes `currentPage`, re-fetches, scrolls to top             |
| `updateUrl()`     | Pushes `/?q=...&page=...` to the browser History API          |
| `escapeHtml()`    | Sanitises all user-derived and API-derived strings before insertion into `innerHTML` |

**Browser History integration:**
- `updateUrl()` calls `window.history.pushState()` after every successful fetch.
- A `popstate` listener re-fetches when the user navigates back/forward.
- On `DOMContentLoaded`, URL params are parsed to restore state on direct link or page refresh.

**XSS prevention:**
All strings inserted into `innerHTML` pass through `escapeHtml()`, which escapes `&`, `<`, `>`, `"`, and `'`. Result links use `target="_blank" rel="noopener"` to prevent tab-napping.

---

## 7. API Reference

### GET /api/search

Search the web and return paginated results.

**Query parameters:**

| Parameter | Type    | Required | Default | Constraints      |
|-----------|---------|----------|---------|------------------|
| `q`       | string  | Yes      | —       | Non-empty        |
| `page`    | integer | No       | `1`     | 1–10 (inclusive) |

**Success response — 200 OK:**

```json
{
  "query": "node.js tutorial",
  "page": 1,
  "totalResults": 4820000,
  "searchTime": 0.38,
  "results": [
    {
      "title": "Node.js — Introduction",
      "link": "https://nodejs.org/en/learn/",
      "displayLink": "nodejs.org",
      "snippet": "A beginner's guide to Node.js...",
      "thumbnail": "https://nodejs.org/static/images/logo.svg"
    }
  ]
}
```

**Error responses:**

| Status | Condition                          | Body fields              |
|--------|------------------------------------|--------------------------|
| 400    | Missing/empty `q`                  | `error`                  |
| 400    | `page` out of range                | `error`                  |
| 403    | Google API key rejected            | `error`, `detail`        |
| 429    | Daily quota exceeded (100/day)     | `error`                  |
| 500    | Unexpected server error            | `error`                  |
| 503    | Credentials not configured         | `error`                  |

---

## 8. Configuration

All sensitive values are supplied through environment variables, never hard-coded.

| Variable         | Required | Description                                      |
|------------------|----------|--------------------------------------------------|
| `GOOGLE_API_KEY` | Yes      | Google Cloud API key with Custom Search enabled  |
| `GOOGLE_CX`      | Yes      | Custom Search Engine ID (from cse.google.com)    |
| `PORT`           | No       | HTTP listen port (default: `3000`)               |

A `.env.example` file is committed to the repository as a template. The real `.env` file must never be committed.

**Google API setup requirements:**
1. Custom Search JSON API enabled in Google Cloud Console.
2. A billing account linked to the project (required even for the free tier).
3. API key with no HTTP-referrer restrictions (server-side requests carry no `Referer` header).
4. Custom Search Engine configured to search the entire web.

---

## 9. Error Handling Strategy

Error handling operates across three layers:

```
searchService.js          routes/search.js           Browser (script.js)
      │                          │                          │
INVALID_QUERY  ──────────────►  (never reaches route)      │
MISSING_CREDENTIALS ─────────►  503                        │
axios 403 ───────────────────►  403 + detail field  ──────► showError()
axios 429 ───────────────────►  429                 ──────► showError()
axios network error ─────────►  500                 ──────► showError()
fetch() failure ─────────────────────────────────────────►  showError()
```

- The service layer throws typed error codes (`INVALID_QUERY`, `MISSING_CREDENTIALS`) for conditions it owns.
- The route layer catches all errors and maps them to HTTP responses, forwarding upstream status codes where appropriate.
- The browser catches both JSON-level `error` fields and `fetch()` rejections, displaying an inline error panel instead of a broken page.

---

## 10. Testing Strategy

Tests live in `tests/` and are run with `jest --coverage --runInBand`.

### 10.1 Unit tests — searchService.test.js

**Approach:** `axios` is mocked with `jest.mock('axios')` so no real HTTP calls are made. Environment variables are set in `beforeEach` and deleted in `afterEach` to ensure isolation between tests.

**Coverage areas:**

| Group                   | What is tested                                                      |
|-------------------------|---------------------------------------------------------------------|
| Successful responses    | Result shape, field mapping, thumbnail null-handling, pagination offset, query trimming, empty items array, missing searchInformation |
| Credential passing      | API key and CX sent as params                                       |
| Validation errors       | Empty string, whitespace-only, null, non-string query              |
| Missing credentials     | Missing API key, missing CX — axios must not be called             |
| Network / API errors    | Network error propagation, HTTP 403 propagation                    |

### 10.2 Integration tests — search.route.test.js

**Approach:** `searchService` is mocked with `jest.mock('../services/searchService')`. `supertest` sends real HTTP requests to the Express app (imported without a live port).

**Coverage areas:**

| Group              | What is tested                                                           |
|--------------------|--------------------------------------------------------------------------|
| Successful searches | 200 status, correct JSON shape, page/query forwarded, query trimming    |
| Input validation   | Missing `q`, empty `q`, whitespace `q`, `page=0`, `page=11`            |
| Service errors     | 503 on missing credentials, 403 with/without Google detail, 429 quota, 500 generic |
| Server routes      | `GET /` returns HTML, unknown routes return 404                         |

### 10.3 Coverage targets

| File                   | Statements | Branches | Lines |
|------------------------|------------|----------|-------|
| routes/search.js       | 100%       | 100%     | 100%  |
| services/searchService.js | 100%    | ~85%     | 100%  |
| server.js              | ~71%       | ~75%     | ~71%  |

The uncovered lines in `server.js` are the `app.listen()` block and the global error handler — both are infrastructure code that is not exercised by unit or integration tests.

**Running tests:**
```bash
npm test            # run all tests with coverage report
npm run test:watch  # re-run on file changes during development
```

---

## 11. Security Considerations

| Concern              | Mitigation                                                                   |
|----------------------|------------------------------------------------------------------------------|
| API key exposure     | Key is read from environment variable server-side; never sent to the browser |
| XSS via results      | All API-sourced and user-sourced strings pass through `escapeHtml()` before `innerHTML` insertion |
| Tab-napping          | Result links use `target="_blank" rel="noopener"`                            |
| Query injection      | Query strings are URL-encoded by `encodeURIComponent()` before fetch; axios encodes params automatically |
| HTTPS to Google      | `axios.get()` targets `https://` only; HTTP is not used                      |
| `.env` exposure      | `.env.example` is committed; `.env` should be added to `.gitignore`          |

---

## 12. Constraints and Known Limitations

| Limitation                     | Detail                                                        |
|--------------------------------|---------------------------------------------------------------|
| 100 queries/day (free tier)    | Google Custom Search JSON API hard cap; upgrading costs $5 per 1,000 additional queries |
| Maximum 10 pages of results    | Google API only returns up to result offset 100 (10 pages × 10 results) |
| No result caching              | Every search triggers a live API call; repeated identical queries consume quota |
| No server-side rendering       | The results `<div>` is populated by client JavaScript; page source will not contain result content |
| Single search provider         | The application is tightly coupled to the Google Custom Search API |

---

## 13. Potential Future Enhancements

| Enhancement                   | Description                                                              |
|-------------------------------|--------------------------------------------------------------------------|
| Result caching                | Cache responses in memory or Redis keyed by `query+page` to preserve quota |
| Rate limiting                 | Add `express-rate-limit` to prevent individual users exhausting the daily quota |
| Search provider abstraction   | Introduce a provider interface so Bing or Brave Search can be swapped in  |
| Autocomplete / suggestions    | Add a `GET /api/suggest` endpoint backed by a suggestions API             |
| Dark mode                     | CSS custom properties for colour tokens and a `prefers-color-scheme` media query |
| Containerisation              | `Dockerfile` and `docker-compose.yml` for reproducible deployments        |
| Structured logging            | Replace `console.error` with a structured logger (e.g. `pino`) for production observability |
