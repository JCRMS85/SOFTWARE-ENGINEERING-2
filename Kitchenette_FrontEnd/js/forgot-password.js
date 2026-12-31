const form = document.querySelector("#forgot-form"); // the form
const { email } = form.elements; // email box
const button = form.querySelector(".submit-btn"); // Send OTP button

form.addEventListener("submit", async (event) => {
  // button clicked
  event.preventDefault(); // no page reload
  clearErrors(form); // start clean
  const captchaToken = getCaptcha(); // CAPTCHA answer
  const address = email.value.trim(); // typed email
  if (!captchaToken) showBelow("captcha-error", "Please complete the CAPTCHA."); // CAPTCHA error
  if (!isEmail(address))
    showFieldError(
      email,
      address ? "Enter a valid email address." : "This field is required.",
    ); // email error
  if (!captchaToken || !isEmail(address)) return; // stop here
  button.disabled = true; // stop double clicks
  try {
    const { ok, result } = await sendToServer("password_reset.php", {
      action: "requestPasswordResetOtp",
      email: address,
      captchaToken,
    }); // ask for code
    if (ok) {
      // request accepted
      sessionStorage.setItem("resetToken", result.flowToken); // remember this reset
      return location.assign("reset-code.html"); // go to code page
    }
    showMessage(form, result.message || "The request could not be completed."); // such as too many requests
  } catch {
    showMessage(form, "Password reset is temporarily unavailable."); // server problem
  }
  button.disabled = false; // allow retry
  resetCaptcha(); // new CAPTCHA
});
