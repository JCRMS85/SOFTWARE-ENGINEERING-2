const form = document.querySelector("#login-form"); // the form
const { email, password } = form.elements; // its two boxes
const button = form.querySelector(".submit-btn"); // Login button
const popup = document.querySelector("#unverified"); // "not verified" message
popup
  .querySelector("button")
  .addEventListener("click", () => location.assign("check-email.html"));

// explain why we are here after an automatic logout
if (location.hash === "#timeout") {
  showMessage(
    form,
    "Session ended\nYou were logged out after 30 minutes of inactivity.",
  );
}

function lock(seconds) {
  // after 3 wrong tries
  localStorage.setItem("lockedUntil", Date.now() + seconds * 1000); // when the lock ends
  showLock(form); // see form-helpers.js
}
showLock(form); // still locked after a refresh

form.addEventListener("submit", async (event) => {
  // Login clicked
  event.preventDefault(); // no page reload
  clearErrors(form); // start clean
  const captchaToken = getCaptcha(); // CAPTCHA answer
  let valid = true; // becomes false if anything is wrong
  const fail = (input, message) => {
    showFieldError(input, message);
    valid = false;
  }; // mark a box
  if (!captchaToken) {
    showBelow("captcha-error", "Please complete the CAPTCHA.");
    valid = false;
  } // CAPTCHA
  if (!email.value.trim())
    fail(email, "This field is required."); // empty
  else if (!isEmail(email.value.trim()))
    fail(email, "Enter a valid email address."); // format
  if (!password.value) fail(password, "This field is required."); // password
  if (!valid) return form.querySelector(".invalid input")?.focus(); // stop, go to first bad box
  button.disabled = true; // stop double clicks
  try {
    const { ok, result } = await sendToServer("login.php", {
      action: "submitLogin",
      email: email.value.trim(),
      password: password.value,
      captchaToken,
    }); // send
    button.disabled = false; // allow again
    if (ok) {
      localStorage.setItem("lastActive", Date.now()); // signed in (see include.js)
      return location.assign(result.redirectUrl || "../index.html"); // customer homepage
    }
    resetCaptcha(); // new CAPTCHA needed
    if (result.lockSeconds) return lock(result.lockSeconds); // locked
    if (result.unverified) {
      // email not yet verified: say why first, the button goes to the code page
      sessionStorage.setItem("registrationFlowToken", result.flowToken); // keep the token
      popup.querySelector(".form-error").textContent =
        "Account not verified\n" +
        (result.message ||
          "Verify your email to sign in. A 6-digit code was sent to you.");
      return popup.showModal();
    }
    showMessage(
      form,
      "Invalid email or password\n" +
        ((result.message !== "Invalid email or password." && result.message) ||
          "Check your credentials and try again."),
    );
  } catch {
    button.disabled = false; // allow retry
    resetCaptcha(); // new CAPTCHA
    showMessage(form, "Login is temporarily unavailable."); // server problem
  }
});
