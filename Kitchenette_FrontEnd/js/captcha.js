// Public site key. Used only if PHP cannot supply one.
const SITE_KEY = "6Ldn2VMuAAAAAKnMqU5JvETL1D5U7d_fNL-f_pxG";

function loadCaptcha() {
  // called by Google when ready
  fetch(BACKEND + "registration_config.php") // ask PHP for the site key
    .then((response) => response.json())
    .then((data) => data.captchaSiteKey || SITE_KEY)
    .catch(() => SITE_KEY)
    .then((sitekey) => grecaptcha.render("captcha", { sitekey }));
}

function getCaptcha() {
  // empty means not ticked
  try {
    return grecaptcha.getResponse();
  } catch {
    return "";
  }
}

function resetCaptcha() {
  // a token works only once
  try {
    grecaptcha.reset();
  } catch {}
}

const googleScript = document.createElement("script");
googleScript.src =
  "https://www.google.com/recaptcha/api.js?onload=loadCaptcha&render=explicit";
// if Google cannot load, show the message in the normal error style (with icon)
googleScript.onerror = () =>
  (document.querySelector("#captcha-error").textContent =
    "CAPTCHA is unavailable. Check your internet and refresh the page.");
document.head.append(googleScript);
