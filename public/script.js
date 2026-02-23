/* ── State ─────────────────────────────────────────────────── */
let currentQuery = '';
let currentPage  = 1;
let totalResults = 0;

const RESULTS_PER_PAGE = 10;

/* ── DOM helpers ───────────────────────────────────────────── */
const $ = id => document.getElementById(id);

/* ── Entry points ──────────────────────────────────────────── */

/** Triggered by Search button (works from either page) */
function doSearch() {
  const isHome = !$('home-page').classList.contains('hidden');
  const query  = isHome
    ? $('home-input').value.trim()
    : $('results-input').value.trim();

  if (!query) return;

  currentQuery = query;
  currentPage  = 1;
  fetchResults(query, 1);
}

/** "I'm Feeling Lucky" – jump straight to the first result */
function doLucky() {
  const query = $('home-input').value.trim();
  if (!query) return;

  currentQuery = query;
  currentPage  = 1;

  fetchResults(query, 1, result => {
    if (result.results && result.results.length > 0) {
      window.location.href = result.results[0].link;
    }
  });
}

/** Return to the home/landing page */
function goHome() {
  $('results-page').classList.add('hidden');
  $('home-page').classList.remove('hidden');
  $('home-input').value = '';
  $('home-input').focus();
  window.history.pushState({}, '', '/');
}

/* ── Fetch ─────────────────────────────────────────────────── */

function fetchResults(query, page, luckyCallback) {
  showLoading(true);

  const url = `/api/search?q=${encodeURIComponent(query)}&page=${page}`;

  fetch(url)
    .then(res => res.json())
    .then(data => {
      showLoading(false);

      if (data.error) {
        showError(data.error);
        return;
      }

      if (typeof luckyCallback === 'function') {
        luckyCallback(data);
        return;
      }

      totalResults = data.totalResults || 0;
      showResultsPage(data);
      updateUrl(query, page);
    })
    .catch(err => {
      showLoading(false);
      showError('Network error – please check your connection and try again.');
      console.error(err);
    });
}

/* ── Rendering ─────────────────────────────────────────────── */

function showResultsPage(data) {
  // Switch pages
  $('home-page').classList.add('hidden');
  $('results-page').classList.remove('hidden');

  // Populate header input
  $('results-input').value = data.query;

  // Meta line
  $('results-meta').textContent = data.totalResults > 0
    ? `About ${data.totalResults.toLocaleString()} results (${data.searchTime.toFixed(2)} seconds)`
    : '';

  // Results
  const container = $('results-container');
  if (!data.results || data.results.length === 0) {
    container.innerHTML = `
      <div class="no-results">
        <h3>No results found for <em>${escapeHtml(data.query)}</em></h3>
        <p>Try different keywords or check your spelling.</p>
      </div>`;
    $('pagination').innerHTML = '';
    return;
  }

  container.innerHTML = data.results.map(renderResult).join('');
  renderPagination(data.page, data.totalResults);
}

function renderResult(item) {
  const thumb = item.thumbnail
    ? `<img class="result-thumbnail" src="${escapeHtml(item.thumbnail)}" alt="" loading="lazy" />`
    : '';

  return `
    <div class="result-item">
      ${thumb}
      <div class="result-body">
        <div class="result-url">${escapeHtml(item.displayLink)}</div>
        <a class="result-title" href="${escapeHtml(item.link)}" target="_blank" rel="noopener">
          ${escapeHtml(item.title)}
        </a>
        <p class="result-snippet">${escapeHtml(item.snippet)}</p>
      </div>
    </div>`;
}

function renderPagination(page, total) {
  const maxPage = Math.min(10, Math.ceil(total / RESULTS_PER_PAGE));
  if (maxPage <= 1) { $('pagination').innerHTML = ''; return; }

  let html = '';

  html += `<button class="page-btn" onclick="goToPage(${page - 1})"
    ${page <= 1 ? 'disabled' : ''}>&laquo; Prev</button>`;

  // Show up to 7 page buttons around the current page
  const start = Math.max(1, page - 3);
  const end   = Math.min(maxPage, start + 6);

  for (let i = start; i <= end; i++) {
    html += `<button class="page-btn ${i === page ? 'active' : ''}"
      onclick="goToPage(${i})">${i}</button>`;
  }

  html += `<button class="page-btn" onclick="goToPage(${page + 1})"
    ${page >= maxPage ? 'disabled' : ''}>Next &raquo;</button>`;

  $('pagination').innerHTML = html;
}

function showError(message) {
  $('home-page').classList.add('hidden');
  $('results-page').classList.remove('hidden');
  $('results-container').innerHTML = `
    <div class="error-msg">
      <h3>Something went wrong</h3>
      <p>${escapeHtml(message)}</p>
    </div>`;
  $('results-meta').textContent = '';
  $('pagination').innerHTML = '';
}

/* ── Navigation ────────────────────────────────────────────── */

function goToPage(page) {
  if (page < 1 || page > 10) return;
  currentPage = page;
  fetchResults(currentQuery, page);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateUrl(query, page) {
  const params = new URLSearchParams({ q: query, page });
  window.history.pushState({ query, page }, '', `/?${params}`);
}

/* ── Keyboard support ──────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
  // Enter key on home input
  $('home-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
  });

  // Enter key on results input
  $('results-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') doSearch();
  });

  // Restore state from URL on load
  const params = new URLSearchParams(window.location.search);
  const q    = params.get('q');
  const page = parseInt(params.get('page')) || 1;

  if (q) {
    $('home-input').value = q;
    currentQuery = q;
    currentPage  = page;
    fetchResults(q, page);
  } else {
    $('home-input').focus();
  }
});

/* ── Browser back/forward ──────────────────────────────────── */
window.addEventListener('popstate', e => {
  if (e.state && e.state.query) {
    currentQuery = e.state.query;
    currentPage  = e.state.page || 1;
    fetchResults(currentQuery, currentPage);
  } else {
    goHome();
  }
});

/* ── Utility ───────────────────────────────────────────────── */
function showLoading(visible) {
  $('loading').classList.toggle('hidden', !visible);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
