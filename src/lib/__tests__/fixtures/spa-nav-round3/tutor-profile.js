// tutor-profile.js — renders a full profile with reviews + review form.
(function () {
  "use strict";

  var id = parseInt(window.getParam("id"), 10);
  var tutor = window.TUTOR_DATA.getById(id);
  var root = document.getElementById("profile-root");

  // Student-added reviews persist in localStorage under "tutosphere_reviews".
  var REVIEW_KEY = "tutosphere_reviews";
  function addedReviews() {
    try { return JSON.parse(localStorage.getItem(REVIEW_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveAdded(reviews) {
    localStorage.setItem(REVIEW_KEY, JSON.stringify(reviews));
  }

  if (!tutor) {
    root.innerHTML = "<div class='empty-state'><div class='big'>😕</div><h3>We couldn't find that tutor</h3><p class='muted'>The profile may have been removed.</p><a href='tutors.html' class='btn btn-outline'>Browse all tutors</a></div>";
    return;
  }

  document.title = tutor.name + " — " + tutor.subject + " tutor | TutorSphere";
  document.querySelector('meta[name="description"]').setAttribute("content", tutor.name + " is a " + tutor.subject + " tutor rated " + tutor.rating + "★. " + tutor.intro);

  function reviewListHTML() {
    var mine = addedReviews()[String(tutor.id)] || [];
    var allReviews = tutor.reviews.concat(mine);
    if (!allReviews.length) return "<p class='muted'>No reviews yet — be the first!</p>";
    return allReviews.map(function (r) {
      return "<div style='padding:14px 0;border-bottom:1px solid var(--border)'>" +
        "<div class='small'><strong>" + window.esc(r.name) + "</strong> <span class='stars'>" + window.starsHTML(r.rating) + "</span></div>" +
        "<p class='small' style='margin:6px 0 0'>" + window.esc(r.text) + "</p></div>";
    }).join("");
  }

  root.innerHTML =
    "<div class='card' style='padding:32px'>" +
      "<div style='display:flex;gap:24px;flex-wrap:wrap;align-items:center'>" +
        window.avatarHTML(tutor, true) +
        "<div style='flex:1;min-width:240px'>" +
          "<h1 style='margin-bottom:4px'>" + window.esc(tutor.name) + "</h1>" +
          "<div class='stars' aria-label='Rated " + tutor.rating + " out of 5'>" + window.starsHTML(tutor.rating) + " <span class='muted small'>" + tutor.rating + " (" + tutor.reviews.length + " reviews)</span></div>" +
          "<div style='margin-top:8px'><span class='badge'>" + window.esc(tutor.subject) + "</span> <span class='badge badge-neutral'>" + window.esc(tutor.location) + "</span></div>" +
        "</div>" +
        "<div style='text-align:right'>" +
          "<div class='rate' style='font-size:1.6rem'>" + window.rupees(tutor.rate) + "<small>/hr</small></div>" +
          "<a href='booking.html?id=" + tutor.id + "' class='btn btn-primary' style='margin-top:10px'>Book " + window.esc(tutor.name.split(" ")[0]) + "</a>" +
        "</div>" +
      "</div>" +
      "<hr style='border:none;border-top:1px solid var(--border);margin:28px 0'>" +
      "<div class='grid grid-2'>" +
        "<div>" +
          "<h3>About</h3>" +
          "<p>" + window.esc(tutor.bio) + "</p>" +
          "<h3>Experience</h3>" +
          "<ul style='padding-left:20px'><li><strong>" + tutor.years + " years</strong> of teaching experience</li>" +
          "<li>" + window.esc(tutor.qualification) + "</li>" +
          "<li>Has taught <strong>" + tutor.students + " students</strong></li></ul>" +
        "</div>" +
        "<div id='review-section'>" +
          "<h3>Student reviews</h3>" +
          "<div id='review-list'>" + reviewListHTML() + "</div>" +
          "<div style='margin-top:20px'>" +
            "<h4>Leave a review</h4>" +
            "<form id='review-form'>" +
              "<div class='field'><label for='rv-name'>Your name</label><input id='rv-name' required placeholder='e.g. Ananya Sharma'></div>" +
              "<div class='field'><label for='rv-rating'>Rating</label><select id='rv-rating'><option value='5'>5 ★</option><option value='4'>4 ★</option><option value='3'>3 ★</option><option value='2'>2 ★</option><option value='1'>1 ★</option></select></div>" +
              "<div class='field'><label for='rv-text'>Review</label><textarea id='rv-text' rows='3' required placeholder='How was your lesson?'></textarea></div>" +
              "<button class='btn btn-secondary' type='submit'>Post review</button>" +
            "</form>" +
            "<p id='review-msg' class='small' style='color:var(--success);margin-top:10px' hidden>Thanks! Your review has been added.</p>" +
          "</div>" +
        "</div>" +
      "</div>" +
    "</div>";

  // Handle review submission (event bound after render).
  document.getElementById("review-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = document.getElementById("rv-name").value.trim();
    var rating = parseInt(document.getElementById("rv-rating").value, 10);
    var text = document.getElementById("rv-text").value.trim();
    if (!name || !text) return;
    var all = addedReviews();
    all[String(tutor.id)] = all[String(tutor.id)] || [];
    all[String(tutor.id)].push({ name: name, rating: rating, text: text });
    saveAdded(all);
    document.getElementById("review-list").innerHTML = reviewListHTML();
    document.getElementById("review-form").reset();
    document.getElementById("review-msg").hidden = false;
  });
})();
