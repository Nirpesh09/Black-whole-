// app.js — shared helpers + shell behaviour (header active link, footer year, search).
(function () {
  "use strict";

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  // Escape user content before injecting as HTML.
  window.esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  // Avatar classes rotate by id for variety.
  window.avClass = function (id) { return "av-" + ((id % 8) + 1); };
  window.initials = function (name) {
    var parts = name.trim().split(/\s+/);
    return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
  };

  // Star rating markup (5 stars, fills based on rating).
  window.starsHTML = function (rating) {
    var out = "";
    for (var i = 1; i <= 5; i++) {
      out += "<span aria-hidden='true'>" + (rating >= i - 0.25 ? "★" : (rating >= i - 0.75 ? "⯨" : "☆")) + "</span>";
    }
    return out;
  };

  // Indian rupees formatting: ₹600, ₹1,200.
  window.rupees = function (n) {
    return "₹" + Number(n).toLocaleString("en-IN");
  };

  // Avatar SVG block used in cards and profiles.
  window.avatarHTML = function (tutor, large) {
    var cls = "avatar" + (large ? " avatar-lg" : "") + " " + window.avClass(tutor.id);
    return "<span class='" + cls + "' role='img' aria-label='Profile photo of " + window.esc(tutor.name) + "'>" + window.esc(window.initials(tutor.name)) + "</span>";
  };

  // Tutor card (reused on home + directory).
  window.tutorCardHTML = function (t) {
    return "<article class='card tutor-card'>" +
      "<a href='tutor-profile.html?id=" + t.id + "' class='tutor-card-body'>" +
      "<div class='avatar-row'>" + window.avatarHTML(t) +
      "<div><div class='small'><strong>" + window.esc(t.name) + "</strong></div>" +
      "<div class='small muted'>" + window.esc(t.subject) + " · " + window.esc(t.location.split(",")[0]) + "</div></div></div>" +
      "<div class='stars' aria-label='Rated " + t.rating + " out of 5'>" + window.starsHTML(t.rating) + "</div>" +
      "<p class='small muted' style='flex:1'>" + window.esc(t.intro) + "</p>" +
      "<div style='display:flex;justify-content:space-between;align-items:center'>" +
      "<span class='rate'>" + window.rupees(t.rate) + "<small>/hr</small></span>" +
      "<span class='badge'>" + t.rating + " ★</span></div>" +
      "</a></article>";
  };

  // Footer year.
  var yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // Home search form -> tutors.html?q=...
  var searchForm = $("#search-form");
  if (searchForm) {
    searchForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var q = $("#search-input").value.trim();
      window.location.href = "tutors.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    });
  }

  // Helper for all "query parameter" reads.
  window.getParam = function (name) {
    var params = new URLSearchParams(window.location.search);
    return params.get(name) || "";
  };
})();
