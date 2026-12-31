const form = document.querySelector("#registration-form"); // the form
const fields = form.elements; // all its inputs
const button = form.querySelector(".submit-btn"); // Create Account button
const rules = {
  // password rules
  length: (v) => v.length >= 8 && new TextEncoder().encode(v).length <= 72, // size (bcrypt limit)
  upper: (v) => /[A-Z]/.test(v), // capital letter
  lower: (v) => /[a-z]/.test(v), // small letter
  digit: (v) => /\d/.test(v), // number
  special: (v) => /[^A-Za-z0-9\s]/.test(v), // symbol
};

fields.password.addEventListener("input", () => {
  // while typing
  for (const [name, passes] of Object.entries(rules)) {
    // each rule
    form
      .querySelector(`[data-rule="${name}"]`)
      .classList.toggle("met", passes(fields.password.value)); // tick it
  }
});

form.addEventListener("submit", async (event) => {
  // button clicked
  event.preventDefault(); // no page reload
  clearErrors(form); // start clean
  const captchaToken = getCaptcha(); // CAPTCHA answer
  let valid = true; // becomes false if anything is wrong
  const fail = (input, message) => {
    showFieldError(input, message);
    valid = false;
  }; // mark a box
  const data = { action: "submitRegistration", captchaToken }; // what we send

  for (const name of [
    "first_name",
    "last_name",
    "email",
    "contact_number",
    "password",
    "confirm_password",
  ]) {
    // each box
    data[name] = name.includes("password")
      ? fields[name].value
      : fields[name].value.trim(); // keep password as typed
    if (!data[name]) fail(fields[name], "This field is required."); // empty
  }
  data.contact_number = data.contact_number.replace(/\s/g, ""); // remove spaces
  if (data.email && !isEmail(data.email))
    fail(fields.email, "Enter a valid email address."); // email format
  if (data.contact_number && !/^09\d{9}$/.test(data.contact_number))
    fail(fields.contact_number, "Use 11 digits starting with 09."); // mobile format
  if (
    data.password &&
    !Object.values(rules).every((passes) => passes(data.password))
  )
    fail(fields.password, "Follow all the password rules."); // policy
  if (data.confirm_password && data.password !== data.confirm_password)
    fail(fields.confirm_password, "Passwords do not match."); // match

  if (!captchaToken) {
    showBelow("captcha-error", "Please complete the CAPTCHA.");
    valid = false;
  } // CAPTCHA
  if (!fields.agreedToTerms.checked) {
    showBelow("terms-error", "Accept Terms of Service and Privacy Policy.");
    valid = false;
  } // terms
  if (!valid) return form.querySelector(".invalid input")?.focus(); // stop here
  data.agreedToTerms = true; // accepted

  button.disabled = true; // stop double clicks
  try {
    const { ok, result } = await sendToServer("registration.php", data); // send
    if (ok) {
      // account accepted
      sessionStorage.setItem("registrationFlowToken", result.flowToken); // keep the token
      return location.assign("check-email.html"); // code page
    }
    for (const [name, message] of Object.entries(result.errors || {})) {
      // errors found by PHP
      if (name === "captcha") showBelow("captcha-error", message);
      else if (name === "agreedToTerms") showBelow("terms-error", message);
      else if (fields[name]) showFieldError(fields[name], message);
    }
    showMessage(form, result.message || "Registration could not be completed."); // server message
  } catch {
    showMessage(form, "Registration is temporarily unavailable."); // server problem
  }
  button.disabled = false; // allow retry
  resetCaptcha(); // new CAPTCHA
});

showLock(form); // no new accounts while the login lock is running
