(function () {
  'use strict';

  var FAV_KEY = 'movie-favourites:v1';
  var KEY_STORE = 'omdb-api-key';
  var API_BASE = 'https://www.omdbapi.com/';

  var els = {
    form: document.getElementById('searchForm'),
    input: document.getElementById('searchInput'),
    button: document.getElementById('searchBtn'),
    quickTags: document.getElementById('quickTags'),
    idle: document.getElementById('stateIdle'),
    loading: document.getElementById('stateLoading'),
    notFound: document.getElementById('stateNotFound'),
    notFoundReason: document.getElementById('notFoundReason'),
    error: document.getElementById('stateError'),
    errorReason: document.getElementById('errorReason'),
    retry: document.getElementById('retryBtn'),
    detail: document.getElementById('detailPanel'),
    detailPoster: document.getElementById('detailPoster'),
    detailTitle: document.getElementById('detailTitle'),
    detailYear: document.getElementById('detailYear'),
    detailRating: document.getElementById('detailRating'),
    detailRuntime: document.getElementById('detailRuntime'),
    detailGenre: document.getElementById('detailGenre'),
    detailPlot: document.getElementById('detailPlot'),
    detailDirector: document.getElementById('detailDirector'),
    detailCast: document.getElementById('detailCast'),
    detailFav: document.getElementById('detailFav'),
    detailClose: document.getElementById('detailClose'),
    results: document.getElementById('resultsPanel'),
    resultsTitle: document.getElementById('resultsTitle'),
    resultsCount: document.getElementById('resultsCount'),
    grid: document.getElementById('movieGrid'),
    favSection: document.getElementById('favSection'),
    favEmpty: document.getElementById('favEmpty'),
    favGrid: document.getElementById('favGrid'),
    favCount: document.getElementById('favCount')
  };

  var favourites = loadFavourites();
  var lastQuery = '';
  var selected = null; // full detail of the movie open in the panel
  var requestId = 0;

  /* ---------- API key ---------- */

  function getApiKey() {
    var configured = (window.MOVIE_CONFIG && window.MOVIE_CONFIG.omdbApiKey || '').trim();
    if (configured) return configured;
    try {
      return (localStorage.getItem(KEY_STORE) || '').trim();
    } catch (err) {
      return '';
    }
  }

  function promptForKey() {
    showState('error');
    els.errorReason.textContent = 'This app needs a free OMDb API key. Enter one to start searching.';
    if (els.retry) {
      els.retry.textContent = 'Enter API key';
      els.retry.onclick = function () {
        var key = window.prompt('Paste your OMDb API key (free from omdbapi.com/apikey.aspx):');
        if (key && key.trim()) {
          try { localStorage.setItem(KEY_STORE, key.trim()); } catch (err) { /* private mode */ }
          els.retry.textContent = 'Try again';
          els.retry.onclick = retryLast;
          showState('idle');
        }
      };
    }
  }

  /* ---------- State machine ---------- */

  function showState(name) {
    ['idle', 'loading', 'notFound', 'error', 'results'].forEach(function (key) {
      els[key].classList.toggle('hidden', key !== name);
    });
  }

  function showDetail(open) {
    els.detail.classList.toggle('hidden', !open);
  }

  /* ---------- Search ---------- */

  els.form.addEventListener('submit', function (event) {
    event.preventDefault();
    var query = els.input.value.trim();
    if (!query) {
      els.input.focus();
      return;
    }
    lastQuery = query;
    runSearch(query);
  });

  els.quickTags.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-query]');
    if (!button) return;
    els.input.value = button.getAttribute('data-query');
    lastQuery = els.input.value;
    runSearch(lastQuery);
  });

  function retryLast() {
    if (lastQuery) runSearch(lastQuery);
    else showState('idle');
  }

  if (els.retry) els.retry.addEventListener('click', retryLast);

  async function runSearch(query) {
    var key = getApiKey();
    if (!key) {
      promptForKey();
      return;
    }

    var id = ++requestId;
    showState('loading');
    showDetail(false);
    setBusy(true);
    els.resultsTitle.textContent = 'Results for “' + query + '”';

    try {
      var data = await fetchJson(API_BASE + '?apikey=' + encodeURIComponent(key) +
        '&s=' + encodeURIComponent(query) + '&type=movie');
      if (id !== requestId) return; // a newer search won

      if (data.Response === 'False') {
        els.notFoundReason.textContent = friendlyMessage(data.Error, query);
        showState('notFound');
        return;
      }

      var movies = (data.Search || []).filter(function (m) { return m && m.imdbID; });
      if (!movies.length) {
        els.notFoundReason.textContent = 'No movies matched “' + query + '”. Try a different title.';
        showState('notFound');
        return;
      }

      renderResults(movies);
      showState('results');
      enrichRatings(movies, id);
    } catch (err) {
      if (id !== requestId) return;
      els.errorReason.textContent = err && err.message
        ? err.message
        : 'Could not reach the movie database. Check your connection and try again.';
      showState('error');
    } finally {
      if (id === requestId) setBusy(false);
    }
  }

  function setBusy(busy) {
    els.button.disabled = busy;
    els.button.textContent = busy ? 'Searching…' : 'Search';
  }

  async function fetchJson(url) {
    var response;
    try {
      response = await fetch(url);
    } catch (err) {
      throw new Error('Network error — check your connection and try again.');
    }

    if (!response.ok) {
      if (response.status === 401) throw new Error('That API key was rejected. Check it and try again.');
      throw new Error('The movie database returned an error (' + response.status + ').');
    }

    try {
      return await response.json();
    } catch (err) {
      throw new Error('The movie database sent an unreadable response.');
    }
  }

  function friendlyMessage(error, query) {
    if (!error) return 'No movies matched “' + query + '”.';
    if (/too many results/i.test(error)) {
      return 'That search was too broad. Add more of the title to narrow it down.';
    }
    if (/invalid api key/i.test(error)) {
      return 'The OMDb API key is invalid. Replace it in movie-config.js or clear the saved key.';
    }
    if (/movie not found/i.test(error)) {
      return 'No movie called “' + query + '” was found. Check the spelling.';
    }
    return error;
  }

  /* ---------- Results grid ---------- */

  function renderResults(movies) {
    els.resultsCount.textContent = movies.length + ' title' + (movies.length === 1 ? '' : 's') + ' found';
    els.grid.innerHTML = movies.map(cardHtml).join('');
    watchPosters(els.grid);
  }

  // OMDb's search endpoint omits ratings, so fetch each result's details in
  // parallel and patch them in when they arrive.
  async function enrichRatings(movies, id) {
    var key = getApiKey();
    var settled = await Promise.allSettled(movies.map(function (movie) {
      return fetchJson(API_BASE + '?apikey=' + encodeURIComponent(key) +
        '&i=' + encodeURIComponent(movie.imdbID ));
    }));
    if (id !== requestId) return; // a newer search replaced this one

    settled.forEach(function (result, index) {
      if (result.status !== 'fulfilled') return;
      var data = result.value;
      if (!data || data.Response === 'False') return;
      var rating = data.imdbRating && data.imdbRating !== 'N/A' ? data.imdbRating : '';
      if (!rating) return;
      var card = findCard(els.grid, movies[index].imdbID);
      var badge = card && card.querySelector('.rating-badge');
      if (!badge) return;
      badge.textContent = '\u2605 ' + rating;
      badge.classList.remove('hidden');
    });
  }

  function findCard(container, imdbId) {
    var cards = container.querySelectorAll('.movie-card');
    for (var i = 0; i < cards.length; i += 1) {
      if (cards[i].getAttribute('data-id') === imdbId) return cards[i];
    }
    return null;
  }

  function watchPosters(container) {
    Array.prototype.forEach.call(container.querySelectorAll('.movie-poster img'), function (img) {
      img.addEventListener('error', function () {
        var holder = img.parentNode;
        img.remove();
        if (!holder.querySelector('.no-poster')) {
          var fallback = document.createElement('span');
          fallback.className = 'no-poster';
          fallback.textContent = 'No poster available';
          holder.appendChild(fallback);
        }
      });
    });
  }

  function cardHtml(movie) {
    var rating = movie.imdbRating && movie.imdbRating !== 'N/A' ? movie.imdbRating : null;
    var fav = isFavourite(movie.imdbID);
    var poster = posterUrl(movie.Poster);

    return '<button type="button" class="movie-card" data-id="' + escapeAttr(movie.imdbID) + '" ' +
      'aria-label="Show details for ' + escapeAttr(movie.Title) + '">' +
        '<span class="movie-poster">' +
          (poster
            ? '<img src="' + escapeAttr(poster) + '" alt="Poster for ' + escapeAttr(movie.Title) + '" loading="lazy">'
            : '<span class="no-poster">No poster available</span>') +
          '<span class="rating-badge' + (rating ? '' : ' hidden') + '">' +
            (rating ? '\u2605 ' + escapeHtml(rating) : '') + '</span>' +
          '<span class="fav-toggle' + (fav ? ' is-fav' : '') + '" role="presentation" aria-hidden="true">' + (fav ? '\u2665' : '\u2661') + '</span>' +
        '</span>' +
        '<span class="movie-meta">' +
          '<span class="movie-title">' + escapeHtml(movie.Title) + '</span>' +
          '<span class="movie-year">' + escapeHtml(movie.Year || '\u2014') + '</span>' +
        '</span>' +
      '</button>';
  }

  els.grid.addEventListener('click', function (event) {
    var card = event.target.closest('.movie-card');
    if (!card) return;
    loadDetail(card.getAttribute('data-id'));
  });

  els.favGrid.addEventListener('click', function (event) {
    var card = event.target.closest('.movie-card');
    if (!card) return;
    loadDetail(card.getAttribute('data-id'));
  });

  /* ---------- Detail ---------- */

  async function loadDetail(imdbId) {
    if (!imdbId) return;
    var key = getApiKey();
    if (!key) { promptForKey(); return; }

    showDetail(true);
    els.detailTitle.textContent = 'Loading…';
    els.detailPlot.textContent = '';
    els.detailPoster.innerHTML = '';
    els.detail.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      var data = await fetchJson(API_BASE + '?apikey=' + encodeURIComponent(key) +
        '&i=' + encodeURIComponent(imdbId) + '&plot=full');
      if (data.Response === 'False') throw new Error(data.Error || 'Could not load that movie.');
      selected = data;
      renderDetail(data);
    } catch (err) {
      els.detailTitle.textContent = 'Could not load details';
      els.detailPlot.textContent = err.message || 'Please try again.';
      els.detailFav.classList.add('hidden');
    }
  }

  function renderDetail(movie) {
    var poster = posterUrl(movie.Poster);
    els.detailPoster.innerHTML = poster
      ? '<img src="' + escapeAttr(poster) + '" alt="Poster for ' + escapeAttr(movie.Title) + '">'
      : '<div class="no-poster">No poster available</div>';
    if (poster) watchPosters(els.detailPoster);

    els.detailTitle.textContent = movie.Title || '—';
    els.detailYear.textContent = movie.Year || '—';
    els.detailRating.textContent = movie.imdbRating && movie.imdbRating !== 'N/A' ? '★ ' + movie.imdbRating + '/10' : 'Not rated';
    els.detailRuntime.textContent = movie.Runtime && movie.Runtime !== 'N/A' ? movie.Runtime : '—';
    els.detailGenre.textContent = movie.Genre && movie.Genre !== 'N/A' ? movie.Genre : '—';
    els.detailPlot.textContent = movie.Plot && movie.Plot !== 'N/A' ? movie.Plot : 'No plot summary available.';
    els.detailDirector.textContent = 'Director: ' + (movie.Director && movie.Director !== 'N/A' ? movie.Director : '—');
    els.detailCast.textContent = 'Cast: ' + (movie.Actors && movie.Actors !== 'N/A' ? movie.Actors : '—');

    els.detailFav.classList.remove('hidden');
    syncFavButton();
  }

  els.detailClose.addEventListener('click', function () {
    showDetail(false);
    selected = null;
  });

  /* ---------- Favourites ---------- */

  function loadFavourites() {
    try {
      var raw = localStorage.getItem(FAV_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (m) { return m && m.imdbID && m.Title; });
    } catch (err) {
      return [];
    }
  }

  function saveFavourites() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favourites));
    } catch (err) {
      /* storage unavailable — favourites stay for this session only */
    }
  }

  function isFavourite(id) {
    return favourites.some(function (m) { return m.imdbID === id; });
  }

  function toggleFavourite(movie) {
    if (!movie || !movie.imdbID) return;
    if (isFavourite(movie.imdbID)) {
      favourites = favourites.filter(function (m) { return m.imdbID !== movie.imdbID; });
    } else {
      favourites.unshift({
        imdbID: movie.imdbID,
        Title: movie.Title,
        Year: movie.Year,
        Poster: movie.Poster,
        imdbRating: movie.imdbRating
      });
    }
    saveFavourites();
    renderFavourites();
    refreshCards();
    syncFavButton();
  }

  function syncFavButton() {
    if (!selected) return;
    var fav = isFavourite(selected.imdbID);
    els.detailFav.textContent = fav ? '♥ Saved to favourites' : '♡ Save to favourites';
    els.detailFav.classList.toggle('is-fav', fav);
  }

  els.detailFav.addEventListener('click', function () {
    if (selected) toggleFavourite(selected);
  });

  function refreshCards() {
    Array.prototype.forEach.call(els.grid.querySelectorAll('.movie-card'), function (card) {
      var badge = card.querySelector('.fav-toggle');
      if (!badge) return;
      var fav = isFavourite(card.getAttribute('data-id'));
      badge.textContent = fav ? '♥' : '♡';
      badge.classList.toggle('is-fav', fav);
    });
  }

  function renderFavourites() {
    els.favCount.textContent = favourites.length + ' saved';
    if (!favourites.length) {
      els.favGrid.classList.add('hidden');
      els.favEmpty.classList.remove('hidden');
      els.favGrid.innerHTML = '';
      return;
    }
    els.favEmpty.classList.add('hidden');
    els.favGrid.classList.remove('hidden');
    els.favGrid.innerHTML = favourites.map(cardHtml).join('');
    watchPosters(els.favGrid);
  }

  /* ---------- Helpers ---------- */

  function posterUrl(url) {
    return url && url !== 'N/A' ? url : '';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function escapeAttr(str) { return escapeHtml(str); }

  /* ---------- Init ---------- */

  renderFavourites();
  showState('idle');

  if (!getApiKey()) {
    // Leave the idle screen up, but say what is needed.
    els.idle.querySelector('p').textContent =
      'This app needs a free OMDb API key. Add it in movie-config.js, or just run a search and paste it when asked.';
  }
})();
