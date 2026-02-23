# Unit Test Document — WebSearch Application

**Version:** 1.0
**Date:** 2026-02-23
**Test Runner:** Jest 29 · Supertest 7
**Total Tests:** 35 · **Total Passing:** 35

---

## Table of Contents

1. [Overview](#1-overview)
2. [Test Environment](#2-test-environment)
   - 2.1 [Tools and Libraries](#21-tools-and-libraries)
   - 2.2 [Mocking Strategy](#22-mocking-strategy)
   - 2.3 [Setup and Teardown](#23-setup-and-teardown)
   - 2.4 [Running the Tests](#24-running-the-tests)
3. [Test File: searchService.test.js](#3-test-file-searchservicetestjs)
   - 3.1 [Test Fixtures](#31-test-fixtures)
   - 3.2 [Successful Responses](#32-successful-responses)
   - 3.3 [Validation Errors](#33-validation-errors)
   - 3.4 [Missing Credentials](#34-missing-credentials)
   - 3.5 [Network and API Errors](#35-network-and-api-errors)
4. [Test File: search.route.test.js](#4-test-file-searchroutetestjs)
   - 4.1 [Test Fixtures](#41-test-fixtures)
   - 4.2 [Successful Searches](#42-successful-searches)
   - 4.3 [Input Validation](#43-input-validation)
   - 4.4 [Service Errors](#44-service-errors)
   - 4.5 [Server Routes](#45-server-routes)
5. [Coverage Summary](#5-coverage-summary)
6. [Test ID Index](#6-test-id-index)

---

## 1. Overview

This document describes every unit and integration test in the WebSearch application. Tests are split across two files that target separate layers of the backend:

| File | Layer under test | Isolation mechanism |
|---|---|---|
| `tests/searchService.test.js` | `services/searchService.js` | `axios` mocked via `jest.mock('axios')` |
| `tests/search.route.test.js` | `routes/search.js` + `server.js` | `searchService` mocked via `jest.mock('../services/searchService')` |

Each test is assigned a unique ID used in the [Test ID Index](#6-test-id-index) for traceability.

- **SS-xx** — SearchService tests
- **SR-xx** — Search Route / Server tests

---

## 2. Test Environment

### 2.1 Tools and Libraries

| Tool | Version | Purpose |
|---|---|---|
| Jest | ^29.7 | Test runner, assertions, mocking, coverage |
| supertest | ^7.2 | HTTP-level integration testing of Express app |
| Node.js | ≥ 18 | Runtime |

### 2.2 Mocking Strategy

**searchService.test.js — axios mock**

`jest.mock('axios')` replaces the entire `axios` module with a Jest mock object before any test runs. Individual tests call `axios.get.mockResolvedValue(...)` or `axios.get.mockRejectedValue(...)` to control the simulated HTTP response. No real network calls are ever made.

A shared factory function `makeGoogleResponse(overrides)` produces a realistic Google Custom Search API response object. Tests pass `overrides` to simulate edge cases (e.g. missing `items`, missing `searchInformation`).

**search.route.test.js — searchService mock**

`jest.mock('../services/searchService')` replaces the service module with auto-mocked stubs. Each test calls `search.mockResolvedValue(...)` or `search.mockRejectedValue(...)` to control what the service returns. This isolates the route layer completely from the service and HTTP layers.

`supertest` wraps the Express `app` exported from `server.js`, firing real HTTP requests against it in-process without binding a TCP port.

### 2.3 Setup and Teardown

**searchService.test.js**

```
beforeEach  →  sets GOOGLE_API_KEY='test-api-key', GOOGLE_CX='test-cx-id'
               calls jest.clearAllMocks()
afterEach   →  deletes GOOGLE_API_KEY and GOOGLE_CX from process.env
```

Environment variables are set and removed around every test to prevent state leakage between tests. Individual credential tests (`SS-13`, `SS-14`) explicitly `delete` one variable inside the test body to simulate missing config.

**search.route.test.js**

```
beforeEach  →  calls jest.clearAllMocks()
```

No environment manipulation is needed here because the service layer is fully mocked and never reads `process.env`.

### 2.4 Running the Tests

```bash
# Run all tests with coverage report
npm test

# Re-run automatically on file changes
npm run test:watch
```

Jest is configured in `package.json` to:
- Match all files under `tests/**/*.test.js`
- Run suites serially (`--runInBand`) to avoid port conflicts
- Collect coverage from `server.js`, `routes/**/*.js`, and `services/**/*.js`
- Write the coverage report to `coverage/`

---

## 3. Test File: searchService.test.js

**Module under test:** `services/searchService.js` — `search(query, page)` function
**Total tests:** 20

### 3.1 Test Fixtures

#### `makeGoogleResponse(overrides)`

Produces a mock axios response that mirrors the real Google Custom Search JSON API shape.

```
data.searchInformation.totalResults  →  '1050000'
data.searchInformation.searchTime    →  '0.42'
data.items[0]
  title        →  'Example Domain'
  link         →  'https://example.com'
  displayLink  →  'example.com'
  snippet      →  'This domain is for use in illustrative examples.'
  pagemap.cse_thumbnail[0].src  →  'https://example.com/thumb.png'
data.items[1]
  title        →  'Another Result'
  link         →  'https://another.com'
  displayLink  →  'another.com'
  snippet      →  'Another example snippet.'
  pagemap      →  {}   (no thumbnail)
```

The `overrides` argument is spread into `data`, allowing individual tests to replace or remove fields (e.g. `{ items: undefined }`).

---

### 3.2 Successful Responses

---

#### SS-01 — Returns structured results for a valid query

| Field | Value |
|---|---|
| **Test ID** | SS-01 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `returns structured results for a valid query` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`.

**Action:** Call `search('example domain')`.

**Assertions:**
- Result object contains `{ query: 'example domain', page: 1, totalResults: 1050000, searchTime: 0.42 }`.
- `result.results` has length 2.

**Purpose:** Confirms the happy-path response is correctly structured and numeric fields are parsed from Google's string values.

---

#### SS-02 — Maps result fields correctly

| Field | Value |
|---|---|
| **Test ID** | SS-02 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `maps result fields correctly` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`.

**Action:** Call `search('example domain')`, inspect `results[0]`.

**Assertions:**
- `results[0]` deep-equals `{ title, link, displayLink, snippet, thumbnail }` with exact values from the mock fixture.

**Purpose:** Verifies the field-mapping logic produces the expected normalised shape for a result that has a thumbnail.

---

#### SS-03 — Sets thumbnail to null when cse_thumbnail is missing

| Field | Value |
|---|---|
| **Test ID** | SS-03 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `sets thumbnail to null when cse_thumbnail is missing` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`. `items[1]` has an empty `pagemap` object (no `cse_thumbnail`).

**Action:** Call `search('example domain')`, inspect `results[1].thumbnail`.

**Assertions:**
- `results[1].thumbnail` is `null`.

**Purpose:** Verifies the optional chaining fallback (`pagemap?.cse_thumbnail?.[0]?.src || null`) handles absent thumbnails without throwing.

---

#### SS-04 — Calculates correct start index for page 2

| Field | Value |
|---|---|
| **Test ID** | SS-04 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `calculates correct start index for page 2` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`.

**Action:** Call `search('node js', 2)`.

**Assertions:**
- `axios.get` was called with params containing `{ start: 11 }`.

**Purpose:** Validates the pagination offset formula `(page - 1) * 10 + 1` for page 2 → start 11.

---

#### SS-05 — Calculates correct start index for page 3

| Field | Value |
|---|---|
| **Test ID** | SS-05 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `calculates correct start index for page 3` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`.

**Action:** Call `search('node js', 3)`.

**Assertions:**
- `axios.get` was called with params containing `{ start: 21 }`.

**Purpose:** Validates the pagination offset formula for page 3 → start 21.

---

#### SS-06 — Defaults to page 1 when page argument is omitted

| Field | Value |
|---|---|
| **Test ID** | SS-06 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `defaults to page 1 when page argument is omitted` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`.

**Action:** Call `search('node js')` without a second argument.

**Assertions:**
- `result.page` equals `1`.
- `axios.get` was called with params containing `{ start: 1 }`.

**Purpose:** Confirms the default parameter `page = 1` is applied and produces `start: 1`.

---

#### SS-07 — Trims whitespace from query before sending

| Field | Value |
|---|---|
| **Test ID** | SS-07 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `trims whitespace from query before sending` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`.

**Action:** Call `search('  spaces around  ')`.

**Assertions:**
- `result.query` equals `'spaces around'` (trimmed).
- `axios.get` was called with params containing `{ q: 'spaces around' }`.

**Purpose:** Verifies `query.trim()` is applied to both the stored query and the outbound API parameter.

---

#### SS-08 — Returns empty results array when API returns no items

| Field | Value |
|---|---|
| **Test ID** | SS-08 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `returns empty results array when API returns no items` |

**Setup:** `axios.get` resolves with `makeGoogleResponse({ items: undefined })`.

**Action:** Call `search('no results query')`.

**Assertions:**
- `result.results` deep-equals `[]`.
- `result.totalResults` equals `1050000` (meta still populated from `searchInformation`).

**Purpose:** Verifies the `data.items || []` fallback handles a missing `items` field without throwing.

---

#### SS-09 — Handles missing searchInformation gracefully

| Field | Value |
|---|---|
| **Test ID** | SS-09 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `handles missing searchInformation gracefully` |

**Setup:** `axios.get` resolves with `{ data: { items: [] } }` — no `searchInformation` field at all.

**Action:** Call `search('query')`.

**Assertions:**
- `result.totalResults` equals `0`.
- `result.searchTime` equals `0`.

**Purpose:** Verifies the `?.` optional chaining and `|| '0'` fallbacks handle a completely absent `searchInformation` object.

---

#### SS-10 — Passes API key and CX to Google API

| Field | Value |
|---|---|
| **Test ID** | SS-10 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › successful responses` |
| **Test name** | `passes API key and CX to Google API` |

**Setup:** `axios.get` resolves with `makeGoogleResponse()`. `GOOGLE_API_KEY='test-api-key'`, `GOOGLE_CX='test-cx-id'` (set in `beforeEach`).

**Action:** Call `search('test')`.

**Assertions:**
- `axios.get` was called with params containing `{ key: 'test-api-key', cx: 'test-cx-id' }`.

**Purpose:** Confirms credentials are read from environment variables and forwarded to the Google API — never hardcoded.

---

### 3.3 Validation Errors

---

#### SS-11 — Throws INVALID_QUERY for an empty string

| Field | Value |
|---|---|
| **Test ID** | SS-11 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › validation errors` |
| **Test name** | `throws INVALID_QUERY for an empty string` |

**Action:** `search('')`

**Assertions:** Rejects with error message `'INVALID_QUERY'`.

---

#### SS-12 — Throws INVALID_QUERY for a whitespace-only string

| Field | Value |
|---|---|
| **Test ID** | SS-12 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › validation errors` |
| **Test name** | `throws INVALID_QUERY for a whitespace-only string` |

**Action:** `search('   ')`

**Assertions:** Rejects with error message `'INVALID_QUERY'`.

**Purpose (SS-11 & SS-12):** Validates that the guard `!query || query.trim() === ''` catches both the empty and whitespace-only cases before any API call is made.

---

#### SS-13 (validation) — Throws INVALID_QUERY when query is null

| Field | Value |
|---|---|
| **Test ID** | SS-13 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › validation errors` |
| **Test name** | `throws INVALID_QUERY when query is null` |

**Action:** `search(null)`

**Assertions:** Rejects with error message `'INVALID_QUERY'`.

---

#### SS-14 (validation) — Throws INVALID_QUERY when query is a non-string type

| Field | Value |
|---|---|
| **Test ID** | SS-14 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › validation errors` |
| **Test name** | `throws INVALID_QUERY when query is a non-string type` |

**Action:** `search(42)`

**Assertions:** Rejects with error message `'INVALID_QUERY'`.

**Purpose (SS-13 & SS-14):** Validates that the `typeof query !== 'string'` type guard catches null and non-string inputs, preventing runtime errors from calling `.trim()` on a non-string.

---

### 3.4 Missing Credentials

---

#### SS-15 — Throws MISSING_CREDENTIALS when GOOGLE_API_KEY is not set

| Field | Value |
|---|---|
| **Test ID** | SS-15 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › missing credentials` |
| **Test name** | `throws MISSING_CREDENTIALS when GOOGLE_API_KEY is not set` |

**Setup:** `delete process.env.GOOGLE_API_KEY` (removes key set by `beforeEach`).

**Action:** `search('test')`

**Assertions:**
- Rejects with error message `'MISSING_CREDENTIALS'`.
- `axios.get` was **not** called.

**Purpose:** Verifies the credential guard fires before any network call when the API key is absent.

---

#### SS-16 — Throws MISSING_CREDENTIALS when GOOGLE_CX is not set

| Field | Value |
|---|---|
| **Test ID** | SS-16 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › missing credentials` |
| **Test name** | `throws MISSING_CREDENTIALS when GOOGLE_CX is not set` |

**Setup:** `delete process.env.GOOGLE_CX`.

**Action:** `search('test')`

**Assertions:**
- Rejects with error message `'MISSING_CREDENTIALS'`.
- `axios.get` was **not** called.

**Purpose:** Same guard verification for the missing CX case.

---

### 3.5 Network and API Errors

---

#### SS-17 — Propagates axios network errors

| Field | Value |
|---|---|
| **Test ID** | SS-17 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › network / API errors` |
| **Test name** | `propagates axios network errors` |

**Setup:** `axios.get.mockRejectedValue(new Error('Network Error'))`.

**Action:** `search('test')`

**Assertions:** Rejects with error message `'Network Error'`.

**Purpose:** Verifies that network-level errors thrown by axios are not swallowed — they propagate to the caller (the route handler) for mapping into an HTTP response.

---

#### SS-18 — Propagates HTTP 403 API errors

| Field | Value |
|---|---|
| **Test ID** | SS-18 |
| **File** | `tests/searchService.test.js` |
| **Describe block** | `search() › network / API errors` |
| **Test name** | `propagates HTTP 403 API errors` |

**Setup:** `axios.get.mockRejectedValue(error)` where `error.response = { status: 403 }`.

**Action:** `search('test')`

**Assertions:** Rejects with an error message containing `'403'`.

**Purpose:** Verifies that HTTP error responses from the Google API (with a `response` object) are propagated so the route handler can inspect `error.response.status`.

---

## 4. Test File: search.route.test.js

**Modules under test:** `routes/search.js` · `server.js`
**Total tests:** 15

### 4.1 Test Fixtures

#### `mockSearchResult(overrides)`

Produces a normalised search result object that matches the shape returned by `searchService.search()`:

```
query         →  'test query'
page          →  1
totalResults  →  5000
searchTime    →  0.31
results[0]
  title        →  'Test Result'
  link         →  'https://test.com'
  displayLink  →  'test.com'
  snippet      →  'A test snippet.'
  thumbnail    →  null
```

The `overrides` argument is spread at the top level, allowing tests to change `page`, `query`, etc.

---

### 4.2 Successful Searches

---

#### SR-01 — Returns 200 and JSON results for a valid query

| Field | Value |
|---|---|
| **Test ID** | SR-01 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › successful searches` |
| **Test name** | `returns 200 and JSON results for a valid query` |

**Setup:** `search.mockResolvedValue(mockSearchResult())`.

**Request:** `GET /api/search?q=test+query`

**Assertions:**
- Status `200`.
- `body.query` equals `'test query'`.
- `body.results` has length 1.
- `body.totalResults` equals `5000`.

**Purpose:** End-to-end happy-path check through the route layer.

---

#### SR-02 — Passes query and page to the search service

| Field | Value |
|---|---|
| **Test ID** | SR-02 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › successful searches` |
| **Test name** | `passes query and page to the search service` |

**Setup:** `search.mockResolvedValue(mockSearchResult({ page: 3 }))`.

**Request:** `GET /api/search?q=node+js&page=3`

**Assertions:** `search` was called with arguments `('node js', 3)`.

**Purpose:** Verifies the route correctly parses both `q` and `page` and forwards them to the service.

---

#### SR-03 — Defaults to page 1 when page param is absent

| Field | Value |
|---|---|
| **Test ID** | SR-03 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › successful searches` |
| **Test name** | `defaults to page 1 when page param is absent` |

**Setup:** `search.mockResolvedValue(mockSearchResult())`.

**Request:** `GET /api/search?q=hello`

**Assertions:** `search` was called with arguments `('hello', 1)`.

**Purpose:** Confirms the route's `page` defaulting logic when the query parameter is absent.

---

#### SR-04 — Trims leading and trailing spaces from query

| Field | Value |
|---|---|
| **Test ID** | SR-04 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › successful searches` |
| **Test name** | `trims leading and trailing spaces from query` |

**Setup:** `search.mockResolvedValue(mockSearchResult({ query: 'trimmed' }))`.

**Request:** `GET /api/search?q=%20%20trimmed%20%20` (URL-encoded leading/trailing spaces)

**Assertions:** `search` was called with `('trimmed', 1)`.

**Purpose:** Verifies `q.trim()` is applied in the route before passing to the service, matching the same behaviour in the service itself.

---

#### SR-05 — Returns results with expected shape

| Field | Value |
|---|---|
| **Test ID** | SR-05 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › successful searches` |
| **Test name** | `returns results with expected shape` |

**Setup:** `search.mockResolvedValue(mockSearchResult())`.

**Request:** `GET /api/search?q=shape+test`

**Assertions:**
- `body` has properties: `query`, `page`, `totalResults`, `searchTime`, `results`.
- `body.results` is an array.

**Purpose:** Schema-level check ensuring the route passes the service response through without modifying its shape.

---

### 4.3 Input Validation

---

#### SR-06 — Returns 400 when q param is missing

| Field | Value |
|---|---|
| **Test ID** | SR-06 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › input validation` |
| **Test name** | `returns 400 when q param is missing` |

**Request:** `GET /api/search` (no parameters)

**Assertions:**
- Status `400`.
- `body.error` matches `/required/i`.
- `search` was **not** called.

**Purpose:** Verifies the route rejects requests before calling the service when `q` is absent entirely.

---

#### SR-07 — Returns 400 when q is an empty string

| Field | Value |
|---|---|
| **Test ID** | SR-07 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › input validation` |
| **Test name** | `returns 400 when q is an empty string` |

**Request:** `GET /api/search?q=`

**Assertions:**
- Status `400`.
- `body.error` matches `/required/i`.

---

#### SR-08 — Returns 400 when q is whitespace only

| Field | Value |
|---|---|
| **Test ID** | SR-08 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › input validation` |
| **Test name** | `returns 400 when q is whitespace only` |

**Request:** `GET /api/search?q=%20%20%20` (three URL-encoded spaces)

**Assertions:**
- Status `400`.
- `body.error` matches `/required/i`.

**Purpose (SR-06, SR-07, SR-08):** Together these three tests verify the route-level guard `!q || q.trim() === ''` across all blank-query variations.

---

#### SR-09 — Returns 400 when page is 0

| Field | Value |
|---|---|
| **Test ID** | SR-09 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › input validation` |
| **Test name** | `returns 400 when page is 0` |

**Request:** `GET /api/search?q=test&page=0`

**Assertions:**
- Status `400`.
- `body.error` matches `/page/i`.

**Purpose:** Validates the lower boundary of the page range check (`pageNum < 1`). This test also covers a past regression where `parseInt('0') || 1` silently converted zero to one — the fix uses an explicit `undefined` check instead.

---

#### SR-10 — Returns 400 when page exceeds 10

| Field | Value |
|---|---|
| **Test ID** | SR-10 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › input validation` |
| **Test name** | `returns 400 when page exceeds 10` |

**Request:** `GET /api/search?q=test&page=11`

**Assertions:**
- Status `400`.
- `body.error` matches `/page/i`.

**Purpose:** Validates the upper boundary of the page range check (`pageNum > 10`), enforcing the Google CSE limit of 100 results (10 pages × 10 results).

---

### 4.4 Service Errors

---

#### SR-11 — Returns 503 when credentials are not configured

| Field | Value |
|---|---|
| **Test ID** | SR-11 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › service errors` |
| **Test name** | `returns 503 when credentials are not configured` |

**Setup:** `search.mockRejectedValue(new Error('MISSING_CREDENTIALS'))`.

**Request:** `GET /api/search?q=test`

**Assertions:**
- Status `503`.
- `body.error` matches `/not configured/i`.

**Purpose:** Verifies the route maps the `MISSING_CREDENTIALS` error code to HTTP 503, signalling a server-side configuration problem rather than a client error.

---

#### SR-12 — Returns 403 with detail when Google API rejects the key

| Field | Value |
|---|---|
| **Test ID** | SR-12 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › service errors` |
| **Test name** | `returns 403 with detail when Google API rejects the key` |

**Setup:** `search` rejects with an error where `error.response.status = 403` and `error.response.data.error.message = 'API key not valid. Please pass a valid API key.'`

**Request:** `GET /api/search?q=test`

**Assertions:**
- Status `403`.
- `body.error` matches `/403/`.
- `body.detail` matches `/API key/i` (Google's actual error message is forwarded).

**Purpose:** Verifies that when Google returns 403 with a message, the route surfaces that message in the `detail` field for easier debugging.

---

#### SR-13 — Returns 403 with fallback detail when Google provides no message

| Field | Value |
|---|---|
| **Test ID** | SR-13 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › service errors` |
| **Test name** | `returns 403 with fallback detail when Google provides no message` |

**Setup:** `search` rejects with an error where `error.response.status = 403` and `error.response.data = {}` (no `error.message`).

**Request:** `GET /api/search?q=test`

**Assertions:**
- Status `403`.
- `body.detail` matches `/API key is valid/i` (generic fallback guidance).

**Purpose:** Verifies the fallback detail message is used when Google's 403 response body contains no `error.message`.

---

#### SR-14 — Returns 429 when daily quota is exceeded

| Field | Value |
|---|---|
| **Test ID** | SR-14 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › service errors` |
| **Test name** | `returns 429 when daily quota is exceeded` |

**Setup:** `search` rejects with an error where `error.response.status = 429`.

**Request:** `GET /api/search?q=test`

**Assertions:**
- Status `429`.
- `body.error` matches `/quota/i`.

**Purpose:** Verifies the route maps HTTP 429 from Google to an informative quota-exceeded message for the client.

---

#### SR-15 — Returns 500 for unexpected service errors

| Field | Value |
|---|---|
| **Test ID** | SR-15 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `GET /api/search › service errors` |
| **Test name** | `returns 500 for unexpected service errors` |

**Setup:** `search.mockRejectedValue(new Error('Unexpected failure'))`.

**Request:** `GET /api/search?q=test`

**Assertions:**
- Status `500`.
- `body.error` matches `/failed/i`.

**Purpose:** Verifies the catch-all error handler returns a generic 500 rather than leaking internal error details for unrecognised failures.

---

### 4.5 Server Routes

---

#### SR-16 — GET / returns 200 HTML

| Field | Value |
|---|---|
| **Test ID** | SR-16 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `Server routes` |
| **Test name** | `GET / returns 200 HTML` |

**Request:** `GET /`

**Assertions:**
- Status `200`.
- `Content-Type` header matches `/html/`.

**Purpose:** Confirms Express serves `public/index.html` for the root route.

---

#### SR-17 — Unknown routes return 404

| Field | Value |
|---|---|
| **Test ID** | SR-17 |
| **File** | `tests/search.route.test.js` |
| **Describe block** | `Server routes` |
| **Test name** | `unknown routes return 404` |

**Request:** `GET /api/unknown-route`

**Assertions:**
- Status `404`.

**Purpose:** Confirms the catch-all 404 middleware in `server.js` is registered and fires for unmatched routes.

---

## 5. Coverage Summary

Results from `npm test` (`jest --coverage`):

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `routes/search.js` | 100% | 100% | 100% | 100% |
| `services/searchService.js` | 100% | ~85% | 100% | 100% |
| `server.js` | ~71% | ~75% | ~25% | ~71% |
| **All files** | **~89%** | **~88%** | **~57%** | **~89%** |

**Notes on uncovered lines:**

- `server.js` lines 16, 26–27, 31–33 — the `app.listen()` callback and the global Express error handler (`(err, req, res, next)`). These are infrastructure-level handlers not exercised by unit or integration tests; they require a running server process or a deliberately thrown middleware error to trigger.
- `services/searchService.js` lines 45–48 — the result-item field mapping for `title`, `link`, `displayLink`, and `snippet` empty-string fallbacks (`|| ''`). These branches fire only when those fields are absent from the Google API response, a scenario not covered by the current fixtures.

---

## 6. Test ID Index

| ID | Test Name | File |
|---|---|---|
| SS-01 | Returns structured results for a valid query | searchService.test.js |
| SS-02 | Maps result fields correctly | searchService.test.js |
| SS-03 | Sets thumbnail to null when cse_thumbnail is missing | searchService.test.js |
| SS-04 | Calculates correct start index for page 2 | searchService.test.js |
| SS-05 | Calculates correct start index for page 3 | searchService.test.js |
| SS-06 | Defaults to page 1 when page argument is omitted | searchService.test.js |
| SS-07 | Trims whitespace from query before sending | searchService.test.js |
| SS-08 | Returns empty results array when API returns no items | searchService.test.js |
| SS-09 | Handles missing searchInformation gracefully | searchService.test.js |
| SS-10 | Passes API key and CX to Google API | searchService.test.js |
| SS-11 | Throws INVALID_QUERY for an empty string | searchService.test.js |
| SS-12 | Throws INVALID_QUERY for a whitespace-only string | searchService.test.js |
| SS-13 | Throws INVALID_QUERY when query is null | searchService.test.js |
| SS-14 | Throws INVALID_QUERY when query is a non-string type | searchService.test.js |
| SS-15 | Throws MISSING_CREDENTIALS when GOOGLE_API_KEY is not set | searchService.test.js |
| SS-16 | Throws MISSING_CREDENTIALS when GOOGLE_CX is not set | searchService.test.js |
| SS-17 | Propagates axios network errors | searchService.test.js |
| SS-18 | Propagates HTTP 403 API errors | searchService.test.js |
| SR-01 | Returns 200 and JSON results for a valid query | search.route.test.js |
| SR-02 | Passes query and page to the search service | search.route.test.js |
| SR-03 | Defaults to page 1 when page param is absent | search.route.test.js |
| SR-04 | Trims leading and trailing spaces from query | search.route.test.js |
| SR-05 | Returns results with expected shape | search.route.test.js |
| SR-06 | Returns 400 when q param is missing | search.route.test.js |
| SR-07 | Returns 400 when q is an empty string | search.route.test.js |
| SR-08 | Returns 400 when q is whitespace only | search.route.test.js |
| SR-09 | Returns 400 when page is 0 | search.route.test.js |
| SR-10 | Returns 400 when page exceeds 10 | search.route.test.js |
| SR-11 | Returns 503 when credentials are not configured | search.route.test.js |
| SR-12 | Returns 403 with detail when Google API rejects the key | search.route.test.js |
| SR-13 | Returns 403 with fallback detail when Google provides no message | search.route.test.js |
| SR-14 | Returns 429 when daily quota is exceeded | search.route.test.js |
| SR-15 | Returns 500 for unexpected service errors | search.route.test.js |
| SR-16 | GET / returns 200 HTML | search.route.test.js |
| SR-17 | Unknown routes return 404 | search.route.test.js |
