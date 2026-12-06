/* ============================================================
   CineSearch — movie search logic
   Views: home → results → details, plus favorites.
   Data: OMDb API (search + per-title detail).
   ============================================================ */

(function () {
  'use strict';

  var API_BASE = 'https://www.omdbapi.com/';
  var KEY_STORE = 'cinesearch:api-key';
  var FAV_STORE = 'cinesearch:favorites';
  var QUERY_STORE = 'cinesearch:recent';

  var views = {
    home: document.getElementById('home'),
    loading: document.getElementById('loading'),
    results: document.getElementById('results'),
    details: document.getElementById('details'),
    favorites: document.getElementById('favorites'),
    notfound: document.getElementById('notfound'),
    error: document.getElementById('error')
  };

  var els = {
    form: document.getElementById('searchForm'),
    input: document.getElementById('searchInput'),
    searchBtn: document.getElementById('searchBtn'),
    genreChips: document.getElementById('genreChips'),
    recentChips: document.getElementById('recentChips'),
    grid: document.getElementById('movieGrid'),
    resultsMeta: document.getElementById('resultsMeta'),
    resultsBack: document.getElementById('resultsBack'),
    detailBack: document.getElementById('detailBack'),
    detailPoster: document.getElementById('detailPoster'),
    detailTitle: document.getElementById('detailTitle'),
    detailSubtitle: document.getElementById('detailSubtitle'),
    detailGenres: document.getElementById('detailGenres'),
    detailPlot: document.getElementById('detailPlot'),
    detailFacts: document.getElementById('detailFacts'),
    detailCast: document.getElementById('detailCast'),
    detailScore: document.getElementById('detailScore'),
    detailFav: document.getElementById('detailFav'),
    favoritesGrid: document.getElementById('favoritesGrid'),
    favoritesMeta: document.getElementById('favoritesMeta'),
    favoritesEmpty: document.getElementById('favoritesEmpty'),
    favoritesBack: document.getElementById('favoritesBack'),
    favoritesDiscover: document.getElementById('favoritesDiscover'),
    notFoundReason: document.getElementById('notFoundReason'),
    notFoundBack: document.getElementById('notFoundBack'),
    errorReason: document.getElementById('errorReason'),
    retryBtn: document.getElementById('retryBtn'),
    navLinks: document.querySelectorAll('.nav-link')
  };

  var state = {
    view: 'home',
    query: '',
    results: [],
    detail: null,
    requestId: 0,
    favorites: loadFavorites()
  };

  /* ---------------- Storage helpers ---------------- */

  function readStore(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* storage unavailable — state lives for this session only */
    }
  }

  function loadFavorites() {
    var saved = readStore(FAV_STORE, []);
    return Array.isArray(saved) ? saved.filter(function (m) { return m && m.imdbID; }) : [];
  }

  function isFavorite(imdbID) {
    return state.favorites.some(function (m) { return m.imdbID === imdbID; });
  }

  function toggleFavorite(movie) {
    if (!movie || !movie.imdbID) return;
    if (isFavorite(movie.imdbID)) {
      state.favorites = state.favorites.filter(function (m) { return m.imdbID !== movie.imdbID; });
    } else {
      state.favorites.unshift({
        imdbID: movie.imdbID,
        Title: movie.Title,
        Year: movie.Year,
        Poster: movie.Poster,
        imdbRating: movie.imdbRating,
        Genre: movie.Genre,
        Plot: movie.Plot
      });
    }
    writeStore(FAV_STORE, state.favorites);
    syncFavoriteButtons();
    if (state.view === 'favorites') renderFavorites();
  }

  /* ---------------- API key ---------------- */

  function getApiKey() {
    var configured = (window.MOVIE_CONFIG && window.MOVIE_CONFIG.omdbApiKey || '').trim();
    if (configured) return configured;
    var stored = readStore(KEY_STORE, '');
    return typeof stored === 'string' ? stored.trim() : '';
  }

  function askForKey() {
    var key = window.prompt('This app needs a free OMDb API key.\nGet one at omdbapi.com/apikey.aspx and paste it here:');
    if (key && key.trim()) {
      writeStore(KEY_STORE, key.trim());
      return true;
    }
    return false;
  }

  /* ---------------- View routing ---------------- */

  function showView(name) {
    Object.keys(views).forEach(function (key) {
      views[key].classList.toggle('hidden', key !== name);
    });
    state.view = name;
    var onHome = name === 'home';
    els.navLinks.forEach(function (link) {
      link.classList.toggle('active', link.getAttribute('data-view') === (onHome ? 'home' : name === 'favorites' ? 'favorites' : ''));
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------- Search ---------------- */

  function runSearch(query) {
    query = (query || '').trim();
    if (!query) { els.input.focus(); return; }
    if (!getApiKey() && !askForKey()) return;

    state.query = query;
    saveRecentQuery(query);
    showView('loading');
    setBusy(true);

    var id = ++state.requestId;

    (async function () {
      try {
        var data = await fetchJson({ s: query, type: 'movie' });
        if (id !== state.requestId) return;

        if (data.Response === 'False' || !Array.isArray(data.Search) || !data.Search.length) {
          els.notFoundReason.textContent = friendlyError(data.Error, query);
          showView('notfound');
          return;
        }

        state.results = data.Search.filter(function (m) { return m && m.imdbID; });
        renderResults(state.results, query);
        showView('results');
        enrichScores(state.results, id);
      } catch (err) {
        if (id !== state.requestId) return;
        els.errorReason.textContent = err.message || 'Could not reach the movie database.';
        showView('error');
      } finally {
        if (id === state.requestId) setBusy(false);
      }
    })();
  }

  function setBusy(busy) {
    els.searchBtn.disabled = busy;
    els.input.disabled = busy;
  }

  async function fetchJson(params) {
    var key = getApiKey();
    if (!key) throw new Error('No API key is configured.');

    var url = API_BASE + '?apikey=' + encodeURIComponent(key);
    Object.keys(params).forEach(function (name) {
      url += '&' + name + '=' + encodeURIComponent(params[name]);
    });

    try {
      var response = await fetch(url);
      if (!response.ok) {
        throw new Error('The movie database returned an error (' + response.status + ').');
      }
      return await response.json();
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error('Network error — check your connection and try again.');
      }
      throw err;
    }
  }

  function friendlyError(message, query) {
    if (!message) return 'No movies matched “' + query + '”. Try a different title.';
    if (/too many results/i.test(message)) return 'That search was too broad — add more of the title.';
    if (/invalid api key/i.test(message)) return 'The OMDb API key was rejected. Replace it in movie-config.js.';
    if (/movie not found/i.test(message)) return 'No movie called “' + query + '” was found.';
    return message;
  }

  /* ---------------- Results ---------------- */

  function renderResults(movies, query) {
    els.resultsMeta.textContent = movies.length + ' result' + (movies.length === 1 ? '' : 's') + ' for “' + query + '”';
    els.grid.innerHTML = movies.map(function (movie) { return cardMarkup(movie); }).join('');
    bindPosterFallbacks(els.grid);
  }

  // The search endpoint omits scores, so each title's detail is fetched in
  // parallel and the score chip is filled in when it arrives.
  function enrichScores(movies, id) {
    var jobs = movies.map(async function (movie) {
      try {
        var data = await fetchJson({ i: movie.imdbID });
        return data && data.Response !== 'False' ? data : null;
      } catch (err) {
        return null;
      }
    });

    Promise.all(jobs).then(function (details) {
      if (id !== state.requestId) return;
      details.forEach(function (detail, index) {
        if (!detail) return;
        var movie = movies[index];
        movie.imdbRating = detail.imdbRating;
        movie.Genre = detail.Genre;
        movie.Plot = detail.Plot;
        var card = els.grid.querySelector('[data-id="' + cssEscape(movie.imdbID) + '"]');
        if (!card) return;
        var chip = card.querySelector('.movie-score');
        var rating = validScore(detail.imdbRating);
        if (chip && rating) {
          chip.innerHTML = starSvg() + escapeHtml(rating);
          chip.classList.remove('hidden');
        }
        var desc = card.querySelector('.movie-description');
        if (desc && detail.Plot && detail.Plot !== 'N/A') desc.textContent = detail.Plot;
      });
    });
  }

  function cardMarkup(movie) {
    var poster = validPoster(movie.Poster);
    var rating = validScore(movie.imdbRating);
    var saved = isFavorite(movie.imdbID);

    return '' +
      '<article class="movie-card" data-id="' + escapeAttr(movie.imdbID) + '">' +
        '<button class="movie-poster" type="button" data-action="open" aria-label="Open ' + escapeAttr(movie.Title) + '">' +
          (poster
            ? '<img src="' + escapeAttr(poster) + '" alt="Poster for ' + escapeAttr(movie.Title) + '" loading="lazy">'
            : '<span class="poster-fallback">No poster</span>') +
          '<span class="movie-score' + (rating ? '' : ' hidden') + '">' + (rating ? starSvg() + escapeHtml(rating) : '') + '</span>' +
          '<span class="favorite-toggle' + (saved ? ' favorite-active' : '') + '" role="button" tabindex="0" ' +
            'data-action="favorite" aria-label="' + (saved ? 'Remove from' : 'Add to') + ' favorites" aria-pressed="' + saved + '">' +
            (saved ? '\u2665' : '\u2661') +
          '</span>' +
        '</button>' +
        '<div class="movie-card-body">' +
          '<h3 class="movie-title">' + escapeHtml(movie.Title) + '</h3>' +
          '<div class="movie-card-meta"><span>' + escapeHtml(movie.Year || '\u2014') + '</span>' +
            '<span>' + escapeHtml(movie.Type || 'movie') + '</span></div>' +
          '<p class="movie-description">' + escapeHtml(shortPlot(movie.Plot)) + '</p>' +
        '</div>' +
      '</article>';
  }

  function shortPlot(plot) {
    return plot && plot !== 'N/A' ? plot : 'Open for the full plot, cast and rating.';
  }

  /* ---------------- Details ---------------- */

  function openDetails(imdbID) {
    if (!imdbID) return;
    if (!getApiKey() && !askForKey()) return;

    var id = ++state.requestId;
    showView('loading');

    (async function () {
      try {
        var data = await fetchJson({ i: imdbID, plot: 'full' });
        if (id !== state.requestId) return;
        if (data.Response === 'False') throw new Error(data.Error || 'Could not load that movie.');
        state.detail = data;
        renderDetails(data);
        showView('details');
      } catch (err) {
        if (id !== state.requestId) return;
        els.errorReason.textContent = err.message || 'Could not load those details.';
        showView('error');
      }
    })();
  }

  function renderDetails(movie) {
    var poster = validPoster(movie.Poster);
    els.detailPoster.innerHTML = poster
      ? '<img src="' + escapeAttr(poster) + '" alt="Poster for ' + escapeAttr(movie.Title) + '">'
      : '<div class="poster-fallback">No poster available</div>';

    els.detailTitle.textContent = movie.Title || '—';
    els.detailSubtitle.textContent = [movie.Year, movie.Rated, movie.Runtime]
      .filter(function (v) { return v && v !== 'N/A'; }).join(' · ') || '—';

    var genres = splitList(movie.Genre);
    els.detailGenres.innerHTML = genres.length
      ? genres.map(function (g) { return '<span>' + escapeHtml(g) + '</span>'; }).join('')
      : '<span>Uncategorised</span>';

    els.detailPlot.textContent = movie.Plot && movie.Plot !== 'N/A' ? movie.Plot : 'No plot summary available.';

    var facts = [
      ['Director', movie.Director],
      ['Released', movie.Released],
      ['Language', movie.Language],
      ['Country', movie.Country],
      ['Awards', movie.Awards],
      ['Box Office', movie.BoxOffice]
    ];
    els.detailFacts.innerHTML = facts
      .filter(function (pair) { return pair[1] && pair[1] !== 'N/A'; })
      .map(function (pair) {
        return '<dl class="detail-fact"><dt>' + escapeHtml(pair[0]) + '</dt><dd>' + escapeHtml(pair[1]) + '</dd></dl>';
      })
      .join('');

    var cast = splitList(movie.Actors);
    els.detailCast.innerHTML = cast.length
      ? cast.map(function (name) { return '<span>' + escapeHtml(name) + '</span>'; }).join('')
      : '<span>Cast not listed</span>';

    var rating = validScore(movie.imdbRating);
    els.detailScore.innerHTML = rating ? starSvg() + escapeHtml(rating + ' / 10') : 'Not rated';

    syncFavoriteButtons();
  }

  function syncFavoriteButtons() {
    if (!state.detail) return;
    var saved = isFavorite(state.detail.imdbID);
    els.detailFav.textContent = saved ? '\u2665 Remove from favorites' : '\u2661 Add to favorites';
    els.detailFav.classList.toggle('is-saved', saved);

    els.grid.querySelectorAll('.movie-card').forEach(function (card) {
      var toggle = card.querySelector('.favorite-toggle');
      if (!toggle) return;
      var fav = isFavorite(card.getAttribute('data-id'));
      toggle.textContent = fav ? '\u2665' : '\u2661';
      toggle.classList.toggle('favorite-active', fav);
      toggle.setAttribute('aria-pressed', String(fav));
      toggle.setAttribute('aria-label', (fav ? 'Remove from' : 'Add to') + ' favorites');
    });
  }

  /* ---------------- Favorites ---------------- */

  function renderFavorites() {
    els.favoritesMeta.textContent = state.favorites.length + ' saved movie' + (state.favorites.length === 1 ? '' : 's');
    if (!state.favorites.length) {
      els.favoritesGrid.classList.add('hidden');
      els.favoritesEmpty.classList.remove('hidden');
      els.favoritesGrid.innerHTML = '';
      return;
    }
    els.favoritesEmpty.classList.add('hidden');
    els.favoritesGrid.classList.remove('hidden');
    els.favoritesGrid.innerHTML = state.favorites.map(function (movie) { return cardMarkup(movie); }).join('');
    bindPosterFallbacks(els.favoritesGrid);
  }

  /* ---------------- Recent searches ---------------- */

  function saveRecentQuery(query) {
    var recent = readStore(QUERY_STORE, []);
    if (!Array.isArray(recent)) recent = [];
    recent = recent.filter(function (q) { return q.toLowerCase() !== query.toLowerCase(); });
    recent.unshift(query);
    writeStore(QUERY_STORE, recent.slice(0, 6));
    renderRecentChips();
  }

  function renderRecentChips() {
    var recent = readStore(QUERY_STORE, []);
    if (!Array.isArray(recent) || !recent.length) return;
    els.recentChips.innerHTML = recent.map(function (q) {
      return '<button class="chip" type="button" data-query="' + escapeAttr(q) + '">' + escapeHtml(q) + '</button>';
    }).join('');
  }

  /* ---------------- Helpers ---------------- */

  function validPoster(url) {
    return url && url !== 'N/A' ? url : '';
  }

  function validScore(value) {
    return value && value !== 'N/A' ? value : '';
  }

  function splitList(value) {
    if (!value || value === 'N/A') return [];
    return value.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
  }

  function starSvg() {
    return '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="m12 2 3 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.9 21.1 7.1 14.2l-5-4.9 6.9-1z"/></svg>';
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function escapeAttr(value) { return escapeHtml(value); }

  function bindPosterFallbacks(container) {
    container.querySelectorAll('.movie-poster img').forEach(function (img) {
      img.addEventListener('error', function () {
        img.replaceWith(Object.assign(document.createElement('span'), {
          className: 'poster-fallback',
          textContent: 'No poster'
        }));
      });
    });
  }

  /* ---------------- Events ---------------- */

  els.form.addEventListener('submit', function (event) {
    event.preventDefault();
    runSearch(els.input.value);
  });

  els.genreChips.addEventListener('click', function (event) {
    var chip = event.target.closest('[data-query]');
    if (!chip) return;
    els.genreChips.querySelectorAll('.genre-chip').forEach(function (c) { c.classList.remove('active'); });
    chip.classList.add('active');
    els.input.value = chip.getAttribute('data-query');
    runSearch(els.input.value);
  });

  els.recentChips.addEventListener('click', function (event) {
    var chip = event.target.closest('[data-query]');
    if (!chip) return;
    els.input.value = chip.getAttribute('data-query');
    runSearch(els.input.value);
  });

  // One delegated handler serves both the results and favorites grids.
  function onGridClick(event) {
    var card = event.target.closest('.movie-card');
    if (!card) return;
    var action = event.target.closest('[data-action]');
    var id = card.getAttribute('data-id');

    if (action && action.getAttribute('data-action') === 'favorite') {
      event.stopPropagation();
      var movie = state.results.concat(state.favorites).filter(function (m) { return m.imdbID === id; })[0];
      if (movie) toggleFavorite(movie);
      return;
    }
    openDetails(id);
  }

  els.grid.addEventListener('click', onGridClick);
  els.favoritesGrid.addEventListener('click', onGridClick);

  // Keyboard access for the favourite toggle inside cards.
  function onGridKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    var toggle = event.target.closest('.favorite-toggle');
    if (!toggle) return;
    event.preventDefault();
    toggle.click();
  }

  els.grid.addEventListener('keydown', onGridKeydown);
  els.favoritesGrid.addEventListener('keydown', onGridKeydown);

  els.detailFav.addEventListener('click', function () {
    if (state.detail) toggleFavorite(state.detail);
  });

  els.detailBack.addEventListener('click', function () {
    showView(state.results.length ? 'results' : 'home');
  });

  els.resultsBack.addEventListener('click', function () { showView('home'); });
  els.favoritesBack.addEventListener('click', function () { showView('home'); });
  els.favoritesDiscover.addEventListener('click', function () { showView('home'); });
  els.notFoundBack.addEventListener('click', function () { showView('home'); els.input.focus(); });
  els.retryBtn.addEventListener('click', function () {
    if (state.query) runSearch(state.query); else showView('home');
  });

  els.navLinks.forEach(function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      var target = link.getAttribute('data-view');
      if (target === 'favorites') { renderFavorites(); showView('favorites'); }
      else { showView('home'); }
    });
  });

  /* ---------------- Init ---------------- */

  renderRecentChips();
  showView('home');
})();
