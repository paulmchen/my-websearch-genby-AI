# WebSearch — Google-like Search App

A lightweight web search application built with Node.js and Express that provides a Google-like search experience. Users type a query into a familiar search interface and get real web results powered by the Google Custom Search JSON API.

---

## Features

- Google-style landing page and results page in a single HTML file
- Real web search results via the Google Custom Search JSON API
- Paginated results (up to 10 pages)
- "I'm Feeling Lucky" button — jumps directly to the first result
- Browser history support (back/forward navigation works correctly)
- Responsive layout for desktop and mobile
- Clear error messages for misconfigured credentials, quota limits, and network failures
- 35 unit and integration tests with coverage reporting

---

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- A Google Cloud account with:
  - **Custom Search JSON API** enabled
  - An **API key**
  - A **Custom Search Engine (CX) ID** configured to search the entire web

---

## Google API Setup

1. **Create an API key**
   - Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **Credentials**
   - Click **Create Credentials** → **API key**
   - Copy the generated key

2. **Enable the Custom Search JSON API**
   - Go to **APIs & Services** → **Library**
   - Search for `Custom Search API` and click **Enable**
   - Ensure a billing account is linked to the project (required even for the free tier)

3. **Create a Custom Search Engine**
   - Go to [cse.google.com](https://cse.google.com/cse/)
   - Click **Add** and configure a new search engine
   - Under **Settings**, enable **Search the entire web**
   - Copy the **Search engine ID**

4. **Check API key restrictions**
   - In Credentials, open your API key
   - Under **API restrictions**, ensure **Custom Search API** is allowed (or set to unrestricted)
   - Under **Application restrictions**, set to **None** for server-side use

> **Free tier:** 100 queries per day. Additional queries cost $5 per 1,000.

---

## Installation

```bash
# Clone the repository
git clone https://github.com/paulmchen/my-websearch-genby-AI.git
cd my-websearch-genby-AI

# Install dependencies
npm install
```

---

## Configuration

Copy the example environment file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env`:

```env
GOOGLE_API_KEY=your_google_api_key_here
GOOGLE_CX=your_custom_search_engine_id_here
PORT=3000
```

> `.env` is listed in `.gitignore` and will never be committed.

---

## Running the App

```bash
# Production
npm start

# Development (auto-restart on file changes — requires nodemon)
npm run dev
```

Open your browser at `http://localhost:3000`.

---

## Running Tests

```bash
# Run all tests with coverage report
npm test

# Watch mode — re-runs tests on file changes
npm run test:watch
```

### Test results

```
Test Suites: 2 passed
Tests:       35 passed
Coverage:
  routes/search.js        100% statements / 100% branches
  services/searchService  100% statements /  ~85% branches
```

---

## Project Structure

```
.
├── server.js                   # Express entry point
├── package.json
├── .env.example                # Credentials template
├── .gitignore
│
├── routes/
│   └── search.js               # GET /api/search — validation & error mapping
│
├── services/
│   └── searchService.js        # Google Custom Search API wrapper
│
├── public/                     # Static frontend (no build step)
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── tests/
│   ├── searchService.test.js   # Unit tests for the service layer
│   └── search.route.test.js    # Integration tests for the route layer
│
├── DESIGN.md                   # Full application design document
└── UNIT_TESTS.md               # Full unit test specification document
```

---

## API Reference

### `GET /api/search`

| Parameter | Type | Required | Default | Constraints |
|---|---|---|---|---|
| `q` | string | Yes | — | Non-empty |
| `page` | integer | No | `1` | 1–10 |

**Success — 200:**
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

| Status | Meaning |
|---|---|
| 400 | Missing/blank `q`, or `page` out of range |
| 403 | Google API key rejected — see `detail` field for reason |
| 429 | Daily query quota exceeded (100 queries/day on free tier) |
| 500 | Unexpected server error |
| 503 | `GOOGLE_API_KEY` or `GOOGLE_CX` not configured |

---

## Troubleshooting

**`403 — This project does not have the access to Custom Search JSON API`**
- The Custom Search API is not enabled in your Google Cloud project. Go to **APIs & Services → Library**, search for `Custom Search API`, and click **Enable**.
- Ensure a billing account is linked to the project.

**`403 — API key not valid`**
- Check that `GOOGLE_API_KEY` in your `.env` matches the key in Google Cloud Console.
- Verify the key has no HTTP-referrer restrictions (server-side requests have no `Referer` header).

**`429 — Quota exceeded`**
- You have used all 100 free queries for the day. Wait until midnight Pacific Time for the quota to reset, or upgrade your Google Cloud billing plan.

---

## Documentation

- [DESIGN.md](./DESIGN.md) — Architecture, component design, API reference, security, and future enhancements
- [UNIT_TESTS.md](./UNIT_TESTS.md) — Full specification of all 35 unit and integration tests

---

## License

MIT
