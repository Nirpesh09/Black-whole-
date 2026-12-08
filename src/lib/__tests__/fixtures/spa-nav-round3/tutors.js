// tutors.js — filterable, searchable tutor directory.
(function () {
  "use strict";

  var tutors = window.TUTOR_DATA.tutors;
  var grid = document.getElementById("tutors-grid");
  var countEl = document.getElementById("result-count");
  var noResults = document.getElementById("no-results");

  // ----- state (mirrors URL params so it persists across reloads) -----
  var state = {
    q: "",
    subjects: { Mathematics: true, Physics: true, Chemistry: true, English: true },
    priceMax: 700,
    minRating: 0
  };

  // ----- subject checkboxes -----
  var subjBox = document.getElementById("subject-filters");
  subjBox.innerHTML = window.TUTOR_DATA.subjects.map(function (s) {
    return "<label class='check'><input type='checkbox' value='" + s + "' checked> " + s + "</label>";
  }).join("");

  var priceSlider = document.getElementById("price-max");
  var priceLabel = document.getElementById("price-label");
  var ratingSelect = document.getElementById("min-rating");
  var searchQ = document.getElementById("search-q");

  // ----- read URL params on load -----
  function readParams() {
    var sp = new URLSearchParams(window.location.search);
    var subj = sp.get("subject");
    if (subj) {
      var fresh = { Mathematics: false, Physics: false, Chemistry: false, English: false };
      fresh[subj] = true;
      state.subjects = fresh;
    }
    var q = sp.get("q");
    if (q) { state.q = q; searchQ.value = q; }
    var p = sp.get("price");
    if (p) { state.priceMax = parseInt(p, 10); priceSlider.value = state.priceMax; }
    var r = sp.get("rating");
    if (r) { state.minRating = parseFloat(r); ratingSelect.value = String(r); }
    syncSubjectBoxes();
  }

  function syncSubjectBoxes() {
    var boxes = subjBox.querySelectorAll("input");
    boxes.forEach(function (b) { b.checked = state.subjects[b.value] === true; });
  }

  // ----- apply UI -> state -----
  function applyFromUI() {
    var boxes = subjBox.querySelectorAll("input");
    boxes.forEach(function (b) { state.subjects[b.value] = b.checked; });
    state.priceMax = parseInt(priceSlider.value, 10);
    state.minRating = parseFloat(ratingSelect.value);
    state.q = searchQ.value.trim().toLowerCase();
    render();
  }

  // ----- filter + render -----
  function filterTutors() {
    return tutors.filter(function (t) {
      if (!state.subjects[t.subject]) return false;
      if (t.rate > state.priceMax) return false;
      if (t.rating < state.minRating) return false;
      if (state.q) {
        var haystack = (t.name + " " + t.subject + " " + t.location).toLowerCase();
        if (haystack.indexOf(state.q) === -1) return false;
      }
      return true;
    });
  }

  function render() {
    var results = filterTutors();
    grid.innerHTML = results.map(window.tutorCardHTML).join("");
    countEl.textContent = results.length + " tutor" + (results.length === 1 ? "" : "s") + " found";
    noResults.hidden = results.length > 0;
    updateUrl();
  }

  function updateUrl() {
    var sp = new URLSearchParams();
    if (state.q) sp.set("q", state.q);
    var activeSubj = Object.keys(state.subjects).filter(function (k) { return state.subjects[k]; });
    if (activeSubj.length === 1) sp.set("subject", activeSubj[0]);
    if (state.priceMax < 700) sp.set("price", String(state.priceMax));
    if (state.minRating > 0) sp.set("rating", String(state.minRating));
    var qs = sp.toString();
    history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
  }

  // ----- events -----
  priceSlider.addEventListener("input", function () {
    priceLabel.textContent = window.rupees(priceSlider.value);
    state.priceMax = parseInt(priceSlider.value, 10);
    render();
  });
  document.getElementById("apply-filters").addEventListener("click", applyFromUI);
  document.getElementById("clear-filters").addEventListener("click", function () {
    state = { q: "", subjects: { Mathematics: true, Physics: true, Chemistry: true, English: true }, priceMax: 700, minRating: 0 };
    searchQ.value = "";
    priceSlider.value = 700;
    priceLabel.textContent = "₹700";
    ratingSelect.value = "0";
    syncSubjectBoxes();
    render();
  });
  document.getElementById("no-results-clear").addEventListener("click", function () {
    document.getElementById("clear-filters").click();
  });
  searchQ.addEventListener("keydown", function (e) { if (e.key === "Enter") applyFromUI(); });

  // init
  readParams();
  priceLabel.textContent = window.rupees(priceSlider.value);
  render();
})();
