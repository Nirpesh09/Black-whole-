// dashboard.js — shows upcoming/past lessons from localStorage bookings.
(function () {
  "use strict";

  var BROK = "tutosphere_bookings";
  var SEED_KEY = "tutosphere_seeded";

  function getBookings() {
    try { return JSON.parse(localStorage.getItem(BROK)) || []; } catch (e) { return []; }
  }
  function saveBookings(list) {
    localStorage.setItem(BROK, JSON.stringify(list));
  }

  // Seed a couple of realistic past lessons the first time someone opens the dashboard.
  function seedIfNeeded() {
    if (localStorage.getItem(SEED_KEY)) return;
    if (getBookings().length > 0) { localStorage.setItem(SEED_KEY, "1"); return; }
    var past = [
      { id: 1001, tutorId: 1, tutorName: "Arjun Mehta", subject: "Mathematics", date: "Mon, 30 Nov", slot: "6:00 PM", rate: 500, status: "past" },
      { id: 1002, tutorId: 4, tutorName: "Sneha Reddy", subject: "Physics", date: "Thu, 26 Nov", slot: "7:00 PM", rate: 450, status: "past" },
      { id: 1003, tutorId: 7, tutorName: "Priya Nair", subject: "English", date: "Sat, 21 Nov", slot: "4:00 PM", rate: 350, status: "past" }
    ];
    saveBookings(past);
    localStorage.setItem(SEED_KEY, "1");
  }

  var state = { tab: "upcoming" };
  var listEl = document.getElementById("lessons-list");
  var emptyEl = document.getElementById("dashboard-empty");

  function lessonCard(b) {
    var isUpcoming = b.status === "upcoming";
    return "<div class='card' style='padding:20px;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center'>" +
      "<div style='display:flex;gap:16px;align-items:center;flex-wrap:wrap'>" +
        window.avatarHTML(window.TUTOR_DATA.getById(b.tutorId), false) +
        "<div>" +
          "<div style='font-weight:700'>" + window.esc(b.tutorName) + "</div>" +
          "<div class='small muted'>" + window.esc(b.subject) + " · " + window.esc(b.date) + " at " + window.esc(b.slot) + "</div>" +
        "</div>" +
      "</div>" +
      "<div style='text-align:right'>" +
        "<div style='font-weight:700'>" + window.rupees(b.rate) + "</div>" +
        (isUpcoming
          ? "<button class='btn btn-ghost btn-sm' data-cancel='" + b.id + "'>Cancel</button>"
          : "<span class='badge badge-neutral'>Completed</span>") +
      "</div>" +
    "</div>";
  }

  function render() {
    var all = getBookings();
    var list = all.filter(function (b) { return state.tab === "upcoming" ? b.status === "upcoming" : b.status === "past"; });

    document.getElementById("stat-upcoming").textContent = all.filter(function (b) { return b.status === "upcoming"; }).length;
    document.getElementById("stat-past").textContent = all.filter(function (b) { return b.status === "past"; }).length;
    document.getElementById("stat-total").textContent = all.length;

    if (state.tab === "upcoming") {
      document.getElementById("tab-upcoming").classList.add("active");
      document.getElementById("tab-past").classList.remove("active");
    } else {
      document.getElementById("tab-past").classList.add("active");
      document.getElementById("tab-upcoming").classList.remove("active");
    }

    if (!list.length) {
      listEl.innerHTML = "";
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    listEl.innerHTML = list.map(lessonCard).join("");

    // bind cancel buttons
    listEl.querySelectorAll("[data-cancel]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = parseInt(btn.getAttribute("data-cancel"), 10);
        if (!confirm("Cancel this lesson?")) return;
        saveBookings(getBookings().filter(function (b) { return b.id !== id; }));
        render();
      });
    });
  }

  document.getElementById("tab-upcoming").addEventListener("click", function () { state.tab = "upcoming"; render(); });
  document.getElementById("tab-past").addEventListener("click", function () { state.tab = "past"; render(); });

  seedIfNeeded();
  render();
})();
