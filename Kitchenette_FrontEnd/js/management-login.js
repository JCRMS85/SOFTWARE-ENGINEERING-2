const form = document.querySelector("#login-form");
const { email, password } = form.elements;
const button = form.querySelector(".submit-btn");
watchLockedEmail();

// Check required fields, email format and CAPTCHA before sending.
function showValidationErrors(captchaToken) {
  let valid = true;
  if (!email.value.trim()) {
    showFieldError(email, "This field is required.");
    valid = false;
  } else if (!isEmail(email.value.trim())) {
    showFieldError(email, "Enter a valid email address.");
    valid = false;
  }
  if (!password.value) {
    showFieldError(password, "This field is required.");
    valid = false;
  }
  if (!captchaToken) {
    showBelow("captcha-error", "Please complete the CAPTCHA.");
    valid = false;
  }
  return valid;
}

// Open the OTP page for a device that is not trusted yet.
function showLoginOtpView(flowToken, address) {
  sessionStorage.setItem("loginFlowToken", flowToken);
  sessionStorage.setItem("loginEmail", address);
  sessionStorage.removeItem("cooldown_loginFlowToken");
  location.assign("login-otp.html");
}

async function submitLogin(event) {
  event.preventDefault();
  clearErrors(form);
  const captchaToken = getCaptcha();
  const address = email.value.trim();
  if (!showValidationErrors(captchaToken)) return;

  // Block double clicks while PHP checks the account.
  button.disabled = true;
  let locked = false;

  try {
    // "portal" tells PHP to accept management roles only.
    const { ok, result } = await KitchenetteAuth.post("login.php", {
      action: "submitLogin",
      portal: "management",
      email: address,
      password: password.value,
      captchaToken,
    });

    const passed = ok && result.success === true;

    // Untrusted device: PHP sent an OTP.
    if (passed && result.otpRequired && result.flowToken) {
      showLoginOtpView(result.flowToken, address);
    } else if (passed) {
      // Trusted device: PHP already created the session.
      if (!redirectToDashboard(result)) showErrorMessage(form, "The dashboard could not be opened.");
    } else if (result.lockSeconds) {
      locked = true;
      showLockoutState(result.lockSeconds);
    } else {
      if (result.errors?.captcha) showBelow("captcha-error", result.errors.captcha);
      // Show PHP's field errors under the matching inputs.
      if (result.errors?.email) showFieldError(email, result.errors.email);
      if (result.errors?.password) showFieldError(password, result.errors.password);
      showErrorMessage(form, result.message || (ok ? "The server returned an incomplete reply." : "Invalid email or password."));
    }
  } catch (error) {
    showErrorMessage(form, error.message || "Login is temporarily unavailable.");
  } finally {
    button.disabled = locked;
    // A CAPTCHA token works only once.
    resetCaptcha();
  }
}
form.addEventListener("submit", submitLogin);

// Explain why the user was sent back here.
const reason = new URLSearchParams(location.search);
if (reason.has("timeout")) showErrorMessage(form, "You were logged out\nYou were inactive for 15 minutes. Please log in again.");
if (reason.has("otp")) showErrorMessage(form, "Too many incorrect attempts. Please log in again.");
