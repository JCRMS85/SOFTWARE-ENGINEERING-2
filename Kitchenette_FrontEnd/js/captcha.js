let captchaWidget = null;
let captchaReady = false;

// Load the public reCAPTCHA site key from the PHP configuration endpoint.
async function loadCaptcha() {
  try {
    const settings = await KitchenetteAuth.get("registration_config.php");

    if (!settings.captchaSiteKey) {
      throw new Error("The CAPTCHA site key is missing from the server settings.");
    }

    // Render Google's real reCAPTCHA widget after its script has loaded.
    captchaWidget = grecaptcha.render("captcha", {
      sitekey: settings.captchaSiteKey,
    });
    captchaReady = true;
  } catch (error) {
    // Show a normal page error when the configuration or CAPTCHA service is unavailable.
    showCaptchaError(error.message || "CAPTCHA is unavailable. Refresh the page.");
  }
}

// Return the CAPTCHA token for the PHP server to verify.
function getCaptcha() {
  if (!captchaReady) return "";

  try {
    return grecaptcha.getResponse(captchaWidget);
  } catch {
    return "";
  }
}

// Ask Google for a fresh CAPTCHA after a rejected form submission.
function resetCaptcha() {
  if (!captchaReady) return;

  try {
    grecaptcha.reset(captchaWidget);
  } catch {
    showCaptchaError("CAPTCHA could not be reset. Refresh the page.");
  }
}

// Keep CAPTCHA loading errors beside the widget.
function showCaptchaError(message) {
  const error = document.querySelector("#captcha-error");
  if (error) error.textContent = message;
}

// Load Google's real reCAPTCHA library and call loadCaptcha when it is ready.
const googleScript = document.createElement("script");
googleScript.src =
  "https://www.google.com/recaptcha/api.js?onload=loadCaptcha&render=explicit";
googleScript.async = true;
googleScript.defer = true;

// Tell the user when the Google CAPTCHA script cannot be reached.
googleScript.onerror = () =>
  showCaptchaError("CAPTCHA is unavailable. Check your internet connection and refresh.");

document.head.append(googleScript);
