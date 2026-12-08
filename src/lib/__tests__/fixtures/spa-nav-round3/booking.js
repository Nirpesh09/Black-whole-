// booking.js — date/slot picker + confirm, persists to localStorage bookings.
(function () {
  "use strict";

  var id = parseInt(window.getParam("id"), 10);
  var tutor = window.TUTOR_DATA.getById(id);
  var root = document.getElementById("booking-root");

  var SLOTS = ["4:00 PM", "5:00 PM", "6:00 PM", "7:00 PM"];
  var BROK = "tutosphere_bookings";

  function getBookings() {
    try { return JSON.parse(localStorage.getItem(BROK)) || []; } catch (e) { return []; }
  }

  if (!tutor) {
    root.innerHTML = "<div class='empty-state'><h3>Tutor not found</h3><a href='tutors.html' class='btn btn-outline'>Browse tutors</a></div>";
    return;
  }

  // next 6 weekdays
  var days = [];
  var d = new Date();
  while (days.length < 6) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) { // not Sunday
      days.push(new Date(d));
    }
  }
  function fmtDay(dt) {
    return dt.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  }

  var state = { day: null, slot: null };

  function render() {
    root.innerHTML =
      "<div class='card' style='padding:32px;max-width:760px;margin:0 auto'>" +
        "<div style='display:flex;gap:16px;align-items:center;flex-wrap:wrap'>" +
          window.avatarHTML(tutor, false) +
          "<div><h1 style='margin:0'>Book " + window.esc(tutor.name) + "</h1>" +
          "<div class='muted small'>" + window.esc(tutor.subject) + " · " + window.rupees(tutor.rate) + "/hr · <span class='stars'>" + window.starsHTML(tutor.rating) + "</span> " + tutor.rating + "</div></div>" +
        "</div>" +
        "<hr style='border:none;border-top:1px solid var(--border);margin:24px 0'>" +

        "<h3>1. Pick a day</h3>" +
        "<div id='day-row' style='display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 24px'>" +
          days.map(function (dt, i) {
            return "<button class='chip' data-day='" + i + "'>" + fmtDay(dt) + "</button>";
          }).join("") +
        "</div>" +

        "<h3>2. Pick a time</h3>" +
        "<div id='slot-row' style='display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 24px'>" +
          SLOTS.map(function (s, i) {
            return "<button class='chip' data-slot='" + i + "' " + (state.day === null ? "disabled" : "") + ">" + s + "</button>";
          }).join("") +
        "</div>" +

        "<h3>3. Review & confirm</h3>" +
        "<div style='background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px;margin:12px 0'>" +
          "<div style='display:flex;justify-content:space-between'><span>Date</span><strong id='sum-date'>—</strong></div>" +
          "<div style='display:flex;justify-content:space-between'><span>Time</span><strong id='sum-slot'>—</strong></div>" +
          "<div style='display:flex;justify-content:space-between'><span>Tutor rate</span><strong id='sum-rate'>—</strong></div>" +
          "<div style='display:flex;justify-content:space-between;border-top:1px solid var(--border);margin-top:8px;padding-top:8px'><span>Total</span><strong id='sum-total' style='font-size:1.2rem'>—</strong></div>" +
        "</div>" +

        "<button id='confirm-btn' class='btn btn-primary' style='width:100%' disabled>Confirm booking</button>" +
        "<p id='confirm-msg' class='small' style='color:var(--success);margin-top:12px' hidden></p>" +
      "</div>";
  }

  function attach() {
    // day chips
    root.querySelectorAll("#day-row .chip").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.day = parseInt(btn.getAttribute("data-day"), 10);
        root.querySelectorAll("#day-row .chip").forEach(function (b) { b.classList.toggle("active", b === btn); });
        // enable slots
        root.querySelectorAll("#slot-row .chip").forEach(function (b) { b.disabled = false; });
        updateSummary();
      });
    });
    root.querySelectorAll("#slot-row .chip").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.slot = parseInt(btn.getAttribute("data-slot"), 10);
        root.querySelectorAll("#slot-row .chip").forEach(function (b) { b.classList.toggle("active", b === btn); });
        updateSummary();
      });
    });
    document.getElementById("confirm-btn").addEventListener("click", confirmBooking);
  }

  function updateSummary() {
    document.getElementById("sum-date").textContent = state.day !== null ? fmtDay(days[state.day]) : "—";
    document.getElementById("sum-slot").textContent = state.slot !== null ? SLOTS[state.slot] : "—";
    document.getElementById("sum-rate").textContent = window.rupees(tutor.rate);
    document.getElementById("sum-total").textContent = state.day !== null && state.slot !== null ? window.rupees(tutor.rate) : "—";
    document.getElementById("confirm-btn").disabled = state.day === null || state.slot === null;
  }

  function confirmBooking() {
    var booking = {
      id: Date.now(),
      tutorId: tutor.id,
      tutorName: tutor.name,
      subject: tutor.subject,
      date: fmtDay(days[state.day]),
      dayIndex: state.day,
      slot: SLOTS[state.slot],
      rate: tutor.rate,
      status: "upcoming",
      bookedAt: new Date().toISOString()
    };
    var all = getBookings();
    all.unshift(booking);
    localStorage.setItem(BROK, JSON.stringify(all));
    document.getElementById("confirm-btn").textContent = "✓ Booked!";
    document.getElementById("confirm-btn").disabled = true;
    document.getElementById("confirm-msg").hidden = false;
    document.getElementById("confirm-msg").innerHTML =
      "Lesson booked for " + booking.date + " at " + booking.slot + ". <a href='dashboard.html'>View in my dashboard →</a>";
  }

  render();
  attach();
  updateSummary();
})();
