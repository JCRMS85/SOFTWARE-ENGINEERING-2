const form = document.querySelector("#login-form");
const { email, password } = form.elements;
const button = form.querySelector(".submit-btn");
const popup = document.querySelector("#unverified");

// Close the unverified-account message without leaving the login page.
document.querySelector("#close-unverified").addEventListener("click", () => {
  popup.close();
});

// Continue to email verification when PHP has issued a registration flow token.
document.querySelector("#go-verify").addEventListener("click", () => {
  if (sessionStorage.getItem("registrationFlowToken")) {
    location.assign("check-email.html?from=login"); // tells the next page why
  }
});

// Validate the login form and send it to the PHP server.
let lockTimer;

// Show the time left while the account is locked.
function showLockoutState(seconds) {
  const end = Date.now() + seconds * 1000;
  clearInterval(lockTimer);
  lockTimer = setInterval(showTimeLeft, 1000);

  function showTimeLeft() {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 0) {
      stopLockCountdown();
      return;
    }
    button.disabled = true;
    const minutes = String(Math.floor(left / 60)).padStart(2, "0");
    const secs = String(left % 60).padStart(2, "0");
    showErrorMessage(form, `Login temporarily locked\nToo many failed attempts. Try again in ${minutes}:${secs}.`);
  }

  showTimeLeft();
}

function stopLockCountdown() {
  clearInterval(lockTimer);
  button.disabled = false;
  showErrorMessage(form, "");
}

// Another email may not be locked, so let the server check it.
email.addEventListener("input", () => {
  if (button.disabled) stopLockCountdown();
});

async function submitLogin(event) {
  // Stop the browser from navigating away before the request completes.
  event.preventDefault();
  clearErrors(form);

  // Read the CAPTCHA response for server-side verification.
  const captchaToken = getCaptcha();
  const address = email.value.trim();
  let valid = true;

  // Check the required email and its format.
  if (!address) {
    showFieldError(email, "This field is required.");
    valid = false;
  } else if (!isEmail(address)) {
    showFieldError(email, "Enter a valid email address.");
    valid = false;
  }

  // Check that the password field is not empty.
  if (!password.value) {
    showFieldError(password, "This field is required.");
    valid = false;
  }

  // Require CAPTCHA before sending the login request.
  if (!captchaToken) {
    showBelow("captcha-error", "Please complete the CAPTCHA.");
    valid = false;
  }

  // Stop when the form is invalid and focus the first problem field.
  if (!valid) {
    form.querySelector(".invalid input")?.focus();
    return;
  }

  // Prevent another login request while PHP checks the credentials.
  button.disabled = true;

  try {
    // Send credentials and CAPTCHA token to the customer login endpoint.
    const { ok, result } = await KitchenetteAuth.post("login.php", {
      action: "submitLogin",
      email: address,
      password: password.value,
      captchaToken,
    });

    if (ok) {
      // Use only a same-site redirect supplied by the backend.
      const nextPage = new URL(result.redirectUrl || "../index.html", location.href);
      const safePage = nextPage.origin === location.origin ? nextPage.href : "../index.html";
      localStorage.setItem("customerLastActive", Date.now()); // start the idle timer
      location.assign(safePage);
      return;
    }

    // Show CAPTCHA or field validation errors returned by PHP.
    Object.entries(result.errors || {}).forEach(([name, message]) => {
      if (name === "captcha") showBelow("captcha-error", message);
      else if (name === "email") showFieldError(email, message);
      else if (name === "password") showFieldError(password, message);
    });

    // Show server-enforced account or IP lockout information without a browser timer.
    if (result.lockSeconds) {
      showLockoutState(result.lockSeconds);
      return;
    }

    // Save the flow token so an unverified Customer can verify the same email.
    if (result.unverified && result.flowToken) {
      sessionStorage.setItem("registrationFlowToken", result.flowToken);
      sessionStorage.setItem("registrationEmail", address);
      sessionStorage.removeItem("cooldown_registrationFlowToken");
      popup.querySelector(".form-error").textContent =
        result.message || "Account not verified. A verification code was sent to your email.";
      popup.showModal();
      return;
    }

    // Keep failed credentials indistinguishable, as required by the SDD.
    showErrorMessage(form, result.message || "Invalid email or password.");
  } catch (error) {
    // Show the connection or server response problem without pretending login worked.
    showErrorMessage(form, error.message || "Login is temporarily unavailable.");
  } finally {
    // Allow another login attempt and refresh the one-use CAPTCHA token.
    // Keep the button off while a lock countdown is running.
    const locked = form.querySelector(".form-error").textContent.startsWith("Login temporarily locked");
    button.disabled = locked;
    resetCaptcha();
  }
}
form.addEventListener("submit", submitLogin);

// Explain why the customer is back on this page after 30 idle minutes.
if (new URLSearchParams(location.search).has("timeout")) {
  showErrorMessage(form, "You were logged out\nYou were inactive for 30 minutes. Please log in again.");
}
