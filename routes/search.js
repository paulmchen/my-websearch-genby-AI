const express = require('express');
const router = express.Router();
const { search } = require('../services/searchService');

router.get('/search', async (req, res) => {
  const { q } = req.query;
  const pageNum = req.query.page !== undefined ? parseInt(req.query.page, 10) : 1;

  if (!q || q.trim() === '') {
    return res.status(400).json({ error: 'Query parameter "q" is required' });
  }

  if (pageNum < 1 || pageNum > 10) {
    return res.status(400).json({ error: 'Page must be between 1 and 10' });
  }

  try {
    const results = await search(q.trim(), pageNum);
    res.json(results);
  } catch (error) {
    if (error.message === 'MISSING_CREDENTIALS') {
      return res.status(503).json({
        error: 'Search service is not configured. Please set GOOGLE_API_KEY and GOOGLE_CX.'
      });
    }

    const status = error.response?.status;
    const googleMessage = error.response?.data?.error?.message;

    if (status === 403) {
      console.error('Google API 403:', googleMessage || error.message);
      return res.status(403).json({
        error: 'Google API access denied (403).',
        detail: googleMessage || 'Check that your API key is valid, the Custom Search API is enabled, and no key restrictions block server requests.',
      });
    }

    if (status === 429) {
      return res.status(429).json({
        error: 'Daily query quota exceeded. Google Custom Search allows 100 free queries/day.',
      });
    }

    console.error('Search error:', error.message);
    res.status(500).json({ error: 'Failed to fetch search results' });
  }
});

module.exports = router;
