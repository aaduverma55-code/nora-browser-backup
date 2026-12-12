document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const query = (params.get('q') || '').trim();
  const modeParam = (params.get('mode') || 'all').toLowerCase();

  const input = document.getElementById('ns-input');
  const form = document.getElementById('ns-form');
  const aiText = document.getElementById('ns-ai-text');
  const resultsEl = document.getElementById('ns-results');

  if (input) input.value = query;
  if (query) document.title = `${query} - NORA Engine`;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q) {
      window.location.href = `search.html?q=${encodeURIComponent(q)}&mode=${encodeURIComponent(modeParam)}`;
    }
  });

  document.querySelectorAll('.ns-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === modeParam);
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode;
      if (m === 'images') {
        window.location.href = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;
      } else if (m === 'videos') {
        window.location.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      } else if (m === 'news') {
        window.location.href = `https://news.google.com/search?q=${encodeURIComponent(query)}`;
      } else {
        window.location.href = `search.html?q=${encodeURIComponent(query)}&mode=${encodeURIComponent(m)}`;
      }
    });
  });

  function renderResults(items) {
    resultsEl.innerHTML = '';
    if (!items || !items.length) {
      const empty = document.createElement('div');
      empty.className = 'ns-result';
      empty.innerHTML = `<span class="ns-snippet">No instant results found for "${query}". Try opening external results below:</span>
        <a href="https://www.google.com/search?q=${encodeURIComponent(query)}">Search "${query}" on Google</a>
        <a href="https://duckduckgo.com/?q=${encodeURIComponent(query)}">Search "${query}" on DuckDuckGo</a>`;
      resultsEl.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'ns-result';
      const a = document.createElement('a');
      a.href = item.url;
      a.textContent = item.title || item.url;
      const u = document.createElement('div');
      u.className = 'ns-url';
      u.textContent = item.url;
      const s = document.createElement('div');
      s.className = 'ns-snippet';
      s.textContent = item.snippet || '';
      card.appendChild(a);
      card.appendChild(u);
      if (item.snippet) card.appendChild(s);
      resultsEl.appendChild(card);
    });
  }

  async function runSearch() {
    if (!query) {
      aiText.textContent = 'Enter a search query above to search with NORA Engine.';
      return;
    }

    let results = [];
    try {
      if (window.NoraAndroid && typeof window.NoraAndroid.searchWeb === 'function') {
        const raw = window.NoraAndroid.searchWeb(query);
        const parsed = JSON.parse(raw || '[]');
        if (Array.isArray(parsed)) results = parsed;
      }
    } catch (_) {}

    if (!results.length) {
      try {
        const resp = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`);
        const data = await resp.json();
        const hits = (data && data.query && data.query.search) || [];
        results = hits.map((h) => ({
          title: h.title,
          url: `https://en.m.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}`,
          snippet: String(h.snippet || '').replace(/<[^>]+>/g, '')
        }));
      } catch (_) {}
    }

    if (results.length > 0) {
      const top = results[0];
      aiText.textContent = top.snippet
        ? `${top.title}: ${top.snippet}`
        : `Top NORA Engine result for "${query}": ${top.title}`;
    } else {
      aiText.textContent = `NORA Engine searched for "${query}".`;
    }
    renderResults(results);
  }

  runSearch();
});
