const axios = require('axios');

const RESULTS_PER_PAGE = 10;
const GOOGLE_API_URL = 'https://www.googleapis.com/customsearch/v1';

/**
 * Performs a web search using the Google Custom Search API.
 * @param {string} query - Search query string
 * @param {number} page  - Page number (1-10)
 * @returns {Promise<object>} Search results
 */
async function search(query, page = 1) {
  if (!query || typeof query !== 'string' || query.trim() === '') {
    throw new Error('INVALID_QUERY');
  }

  const apiKey = process.env.GOOGLE_API_KEY;
  const cx = process.env.GOOGLE_CX;

  if (!apiKey || !cx) {
    throw new Error('MISSING_CREDENTIALS');
  }

  const start = (page - 1) * RESULTS_PER_PAGE + 1;

  const response = await axios.get(GOOGLE_API_URL, {
    params: {
      key: apiKey,
      cx,
      q: query.trim(),
      start,
      num: RESULTS_PER_PAGE,
    },
    timeout: 10000,
  });

  const data = response.data;

  return {
    query: query.trim(),
    page,
    totalResults: parseInt(data.searchInformation?.totalResults || '0', 10),
    searchTime: parseFloat(data.searchInformation?.searchTime || '0'),
    results: (data.items || []).map(item => ({
      title: item.title || '',
      link: item.link || '',
      displayLink: item.displayLink || '',
      snippet: item.snippet || '',
      thumbnail: item.pagemap?.cse_thumbnail?.[0]?.src || null,
    })),
  };
}

module.exports = { search };
