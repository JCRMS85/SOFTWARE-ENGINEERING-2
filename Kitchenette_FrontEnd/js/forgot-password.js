const form = document.querySelector("#forgot-form");
const { email } = form.elements;
const button = form.querySelector(".submit-btn");

// Validate the email and CAPTCHA before requesting a password-reset code.
async function requestPasswordResetOtp(event) {
  // Keep the visitor on the page until PHP returns a result.
  event.preventDefault();
  clearErrors(form);

  // Read the email and CAPTCHA response.
  const address = email.value.trim();
  const captchaToken = getCaptcha();
  let valid = true;

  // Check the email field and its format.
  if (!address) {
    showFieldError(email, "This field is required.");
    valid = false;
  } else if (!isEmail(address)) {
    showFieldError(email, "Enter a valid email address.");
    valid = false;
  }

  // Require a real CAPTCHA token.
  if (!captchaToken) {
    showBelow("captcha-error", "Please complete the CAPTCHA.");
    valid = false;
  }

  // Do not send an incomplete form.
  if (!valid) return;

  // Prevent double submissions while PHP handles the OTP request.
  button.disabled = true;

  try {
    // Send the reset request to the PHP password-reset endpoint.
    const { ok, result } = await KitchenetteAuth.post("password_reset.php", {
      action: "requestPasswordResetOtp",
      email: address,
      captchaToken,
    });

    if (ok && result.flowToken) {
      // Keep the server-issued reset token and email for OTP verification.
      sessionStorage.setItem("resetToken", result.flowToken);
      sessionStorage.setItem("resetEmail", address);
      sessionStorage.removeItem("cooldown_resetToken");
      location.assign("reset-code.html");
      return;
    }

    // Show CAPTCHA and email validation errors returned by PHP.
    Object.entries(result.errors || {}).forEach(([name, message]) => {
      if (name === "captcha") showBelow("captcha-error", message);
      else if (name === "email") showFieldError(email, message);
    });

    // Show the generic server response without revealing whether the email exists.
    showErrorMessage(form, result.message || "The request could not be completed.");
  } catch (error) {
    // Show a connection error when the PHP server cannot be reached.
    showErrorMessage(form, error.message || "Password reset is temporarily unavailable.");
  } finally {
    // Let the visitor retry and require a fresh CAPTCHA token.
    button.disabled = false;
    resetCaptcha();
  }
}
form.addEventListener("submit", requestPasswordResetOtp);
