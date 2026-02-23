/**
 * Unit tests for services/searchService.js
 *
 * axios is mocked so no real HTTP calls are made.
 */

jest.mock('axios');
const axios = require('axios');
const { search } = require('../services/searchService');

// ── helpers ──────────────────────────────────────────────────────

function makeGoogleResponse(overrides = {}) {
  return {
    data: {
      searchInformation: { totalResults: '1050000', searchTime: '0.42' },
      items: [
        {
          title: 'Example Domain',
          link: 'https://example.com',
          displayLink: 'example.com',
          snippet: 'This domain is for use in illustrative examples.',
          pagemap: { cse_thumbnail: [{ src: 'https://example.com/thumb.png' }] },
        },
        {
          title: 'Another Result',
          link: 'https://another.com',
          displayLink: 'another.com',
          snippet: 'Another example snippet.',
          pagemap: {},
        },
      ],
      ...overrides,
    },
  };
}

// ── setup / teardown ──────────────────────────────────────────────

beforeEach(() => {
  process.env.GOOGLE_API_KEY = 'test-api-key';
  process.env.GOOGLE_CX = 'test-cx-id';
  jest.clearAllMocks();
});

afterEach(() => {
  delete process.env.GOOGLE_API_KEY;
  delete process.env.GOOGLE_CX;
});

// ── tests ─────────────────────────────────────────────────────────

describe('search()', () => {
  describe('successful responses', () => {
    test('returns structured results for a valid query', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      const result = await search('example domain');

      expect(result).toMatchObject({
        query: 'example domain',
        page: 1,
        totalResults: 1050000,
        searchTime: 0.42,
      });
      expect(result.results).toHaveLength(2);
    });

    test('maps result fields correctly', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      const { results } = await search('example domain');

      expect(results[0]).toEqual({
        title: 'Example Domain',
        link: 'https://example.com',
        displayLink: 'example.com',
        snippet: 'This domain is for use in illustrative examples.',
        thumbnail: 'https://example.com/thumb.png',
      });
    });

    test('sets thumbnail to null when cse_thumbnail is missing', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      const { results } = await search('example domain');

      expect(results[1].thumbnail).toBeNull();
    });

    test('calculates correct start index for page 2', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      await search('node js', 2);

      expect(axios.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ params: expect.objectContaining({ start: 11 }) })
      );
    });

    test('calculates correct start index for page 3', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      await search('node js', 3);

      expect(axios.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ params: expect.objectContaining({ start: 21 }) })
      );
    });

    test('defaults to page 1 when page argument is omitted', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      const result = await search('node js');

      expect(result.page).toBe(1);
      expect(axios.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ params: expect.objectContaining({ start: 1 }) })
      );
    });

    test('trims whitespace from query before sending', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      const result = await search('  spaces around  ');

      expect(result.query).toBe('spaces around');
      expect(axios.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ params: expect.objectContaining({ q: 'spaces around' }) })
      );
    });

    test('returns empty results array when API returns no items', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse({ items: undefined }));

      const result = await search('no results query');

      expect(result.results).toEqual([]);
      expect(result.totalResults).toBe(1050000);
    });

    test('handles missing searchInformation gracefully', async () => {
      axios.get.mockResolvedValue({
        data: { items: [] },
      });

      const result = await search('query');

      expect(result.totalResults).toBe(0);
      expect(result.searchTime).toBe(0);
    });

    test('passes API key and CX to Google API', async () => {
      axios.get.mockResolvedValue(makeGoogleResponse());

      await search('test');

      expect(axios.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          params: expect.objectContaining({
            key: 'test-api-key',
            cx: 'test-cx-id',
          }),
        })
      );
    });
  });

  describe('validation errors', () => {
    test('throws INVALID_QUERY for an empty string', async () => {
      await expect(search('')).rejects.toThrow('INVALID_QUERY');
    });

    test('throws INVALID_QUERY for a whitespace-only string', async () => {
      await expect(search('   ')).rejects.toThrow('INVALID_QUERY');
    });

    test('throws INVALID_QUERY when query is null', async () => {
      await expect(search(null)).rejects.toThrow('INVALID_QUERY');
    });

    test('throws INVALID_QUERY when query is a non-string type', async () => {
      await expect(search(42)).rejects.toThrow('INVALID_QUERY');
    });
  });

  describe('missing credentials', () => {
    test('throws MISSING_CREDENTIALS when GOOGLE_API_KEY is not set', async () => {
      delete process.env.GOOGLE_API_KEY;

      await expect(search('test')).rejects.toThrow('MISSING_CREDENTIALS');
      expect(axios.get).not.toHaveBeenCalled();
    });

    test('throws MISSING_CREDENTIALS when GOOGLE_CX is not set', async () => {
      delete process.env.GOOGLE_CX;

      await expect(search('test')).rejects.toThrow('MISSING_CREDENTIALS');
      expect(axios.get).not.toHaveBeenCalled();
    });
  });

  describe('network / API errors', () => {
    test('propagates axios network errors', async () => {
      axios.get.mockRejectedValue(new Error('Network Error'));

      await expect(search('test')).rejects.toThrow('Network Error');
    });

    test('propagates HTTP 403 API errors', async () => {
      const err = new Error('Request failed with status code 403');
      err.response = { status: 403 };
      axios.get.mockRejectedValue(err);

      await expect(search('test')).rejects.toThrow('403');
    });
  });
});
