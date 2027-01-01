function showMessage(form, message) {
  // main message of a form
  form.querySelector(".form-error").textContent = message; // write it
}

function showFieldError(input, message) {
  // error under one box
  input.parentElement.classList.add("invalid"); // red border
  input.closest("label").querySelector("small").textContent = message; // write it
}

function showBelow(id, message) {
  // error under the CAPTCHA or terms
  document.getElementById(id).textContent = message; // write it
}

function clearErrors(form) {
  // remove old errors
  showMessage(form, ""); // clear main message
  form
    .querySelectorAll(".invalid")
    .forEach((box) => box.classList.remove("invalid")); // remove red
  form.querySelectorAll("small").forEach((text) => (text.textContent = "")); // clear text
}

function showSuccess(form, message) {
  // green confirmation message
  form.querySelector(".form-success").textContent = message;
}

// While the 5-minute lock runs: black out the form's main button, turn off
// "Register Account" and show the time left. The end time is saved, so
// refreshing or opening another page does not remove the lock.
function showLock(form) {
  const end = Number(localStorage.getItem("lockedUntil"));
  if (Date.now() >= end) return; // no lock running
  const button = form.querySelector(".submit-btn");
  const link = form.querySelector(".register-link"); // only on the login page
  button.disabled = true;
  button.classList.add("locked");
  link?.removeAttribute("href"); // a link without href cannot be opened
  let timer;

  function tick() {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); // seconds
    const time = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`; // mm:ss
    if (left && localStorage.getItem("lockedUntil")) {
      return showMessage(form, `Account locked\nToo many sign-in attempts. Try again in ${time}.`);
    }
    // finished: put everything back
    clearInterval(timer);
    localStorage.removeItem("lockedUntil");
    showMessage(form, "");
    button.disabled = false;
    button.classList.remove("locked");
    link?.setAttribute("href", "registration.html");
  }
  timer = setInterval(tick, 1000);
  tick(); // show right away
}

const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); // looks like an email

// Eye buttons: show or hide the password in the box beside them.
// The icon shows the current state (slashed = hidden, open = visible).
document.querySelectorAll(".eye").forEach((button) => {
  button.addEventListener("click", () => {
    const input = button.previousElementSibling; // the password box
    const show = input.type === "password"; // is it hidden right now?
    input.type = show ? "text" : "password";
    button.classList.toggle("showing", show); // swaps the icon in form.css
    button.setAttribute("aria-label", show ? "Hide password" : "Show password"); // for screen readers
  });
});
