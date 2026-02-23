/**
 * Integration tests for routes/search.js
 *
 * The searchService module is mocked so the route layer can be
 * tested in isolation without real HTTP calls.
 */

jest.mock('../services/searchService');
const request = require('supertest');
const app = require('../server');
const { search } = require('../services/searchService');

// ── helper ────────────────────────────────────────────────────────

function mockSearchResult(overrides = {}) {
  return {
    query: 'test query',
    page: 1,
    totalResults: 5000,
    searchTime: 0.31,
    results: [
      {
        title: 'Test Result',
        link: 'https://test.com',
        displayLink: 'test.com',
        snippet: 'A test snippet.',
        thumbnail: null,
      },
    ],
    ...overrides,
  };
}

beforeEach(() => jest.clearAllMocks());

// ── GET /api/search ───────────────────────────────────────────────

describe('GET /api/search', () => {
  describe('successful searches', () => {
    test('returns 200 and JSON results for a valid query', async () => {
      search.mockResolvedValue(mockSearchResult());

      const res = await request(app).get('/api/search?q=test+query');

      expect(res.status).toBe(200);
      expect(res.body.query).toBe('test query');
      expect(res.body.results).toHaveLength(1);
      expect(res.body.totalResults).toBe(5000);
    });

    test('passes query and page to the search service', async () => {
      search.mockResolvedValue(mockSearchResult({ page: 3 }));

      await request(app).get('/api/search?q=node+js&page=3');

      expect(search).toHaveBeenCalledWith('node js', 3);
    });

    test('defaults to page 1 when page param is absent', async () => {
      search.mockResolvedValue(mockSearchResult());

      await request(app).get('/api/search?q=hello');

      expect(search).toHaveBeenCalledWith('hello', 1);
    });

    test('trims leading and trailing spaces from query', async () => {
      search.mockResolvedValue(mockSearchResult({ query: 'trimmed' }));

      await request(app).get('/api/search?q=%20%20trimmed%20%20');

      expect(search).toHaveBeenCalledWith('trimmed', 1);
    });

    test('returns results with expected shape', async () => {
      search.mockResolvedValue(mockSearchResult());

      const res = await request(app).get('/api/search?q=shape+test');

      expect(res.body).toHaveProperty('query');
      expect(res.body).toHaveProperty('page');
      expect(res.body).toHaveProperty('totalResults');
      expect(res.body).toHaveProperty('searchTime');
      expect(res.body).toHaveProperty('results');
      expect(Array.isArray(res.body.results)).toBe(true);
    });
  });

  describe('input validation', () => {
    test('returns 400 when q param is missing', async () => {
      const res = await request(app).get('/api/search');

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/required/i);
      expect(search).not.toHaveBeenCalled();
    });

    test('returns 400 when q is an empty string', async () => {
      const res = await request(app).get('/api/search?q=');

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/required/i);
    });

    test('returns 400 when q is whitespace only', async () => {
      const res = await request(app).get('/api/search?q=%20%20%20');

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/required/i);
    });

    test('returns 400 when page is 0', async () => {
      const res = await request(app).get('/api/search?q=test&page=0');

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/page/i);
    });

    test('returns 400 when page exceeds 10', async () => {
      const res = await request(app).get('/api/search?q=test&page=11');

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/page/i);
    });
  });

  describe('service errors', () => {
    test('returns 503 when credentials are not configured', async () => {
      search.mockRejectedValue(new Error('MISSING_CREDENTIALS'));

      const res = await request(app).get('/api/search?q=test');

      expect(res.status).toBe(503);
      expect(res.body.error).toMatch(/not configured/i);
    });

    test('returns 403 with detail when Google API rejects the key', async () => {
      const err = new Error('Request failed with status code 403');
      err.response = {
        status: 403,
        data: { error: { message: 'API key not valid. Please pass a valid API key.' } },
      };
      search.mockRejectedValue(err);

      const res = await request(app).get('/api/search?q=test');

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/403/);
      expect(res.body.detail).toMatch(/API key/i);
    });

    test('returns 403 with fallback detail when Google provides no message', async () => {
      const err = new Error('Request failed with status code 403');
      err.response = { status: 403, data: {} };
      search.mockRejectedValue(err);

      const res = await request(app).get('/api/search?q=test');

      expect(res.status).toBe(403);
      expect(res.body.detail).toMatch(/API key is valid/i);
    });

    test('returns 429 when daily quota is exceeded', async () => {
      const err = new Error('Request failed with status code 429');
      err.response = { status: 429, data: {} };
      search.mockRejectedValue(err);

      const res = await request(app).get('/api/search?q=test');

      expect(res.status).toBe(429);
      expect(res.body.error).toMatch(/quota/i);
    });

    test('returns 500 for unexpected service errors', async () => {
      search.mockRejectedValue(new Error('Unexpected failure'));

      const res = await request(app).get('/api/search?q=test');

      expect(res.status).toBe(500);
      expect(res.body.error).toMatch(/failed/i);
    });
  });
});

// ── Static / misc routes ──────────────────────────────────────────

describe('Server routes', () => {
  test('GET / returns 200 HTML', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
  });

  test('unknown routes return 404', async () => {
    const res = await request(app).get('/api/unknown-route');

    expect(res.status).toBe(404);
  });
});
