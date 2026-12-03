const filters = document.querySelector("#filters");
const result = document.querySelector("#result");
const buttons = filters.querySelectorAll("button[data-day]");

function showDay(activeButton) {
  for (const button of buttons) {
    const selected = button === activeButton;
    const section = document.getElementById(button.dataset.day);
    button.setAttribute("aria-pressed", String(selected));
    section.hidden = !selected;
    if (selected) {
      const count = section.querySelectorAll("li").length;
      result.textContent = count + (count === 1 ? " class on " : " classes on ") + button.textContent + ".";
    }
  }
}

for (const button of buttons) {
  button.addEventListener("click", () => showDay(button));
}
showDay(buttons[0]);
filters.hidden = false;
