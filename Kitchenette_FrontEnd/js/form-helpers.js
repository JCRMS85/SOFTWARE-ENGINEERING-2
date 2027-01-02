// Show a form-level message returned by the page or PHP.
function showErrorMessage(form, message) {
  form.querySelector(".form-error").textContent = message;
}

// Mark one input and show its validation message.
function showFieldError(input, message) {
  input.parentElement.classList.add("invalid");
  input.closest("label").querySelector("small").textContent = message;
}

// Show a message below an item such as CAPTCHA or Terms acceptance.
function showBelow(id, message) {
  document.getElementById(id).textContent = message;
}

// Clear old errors before checking a new submission.
function clearErrors(form) {
  showErrorMessage(form, "");
  form.querySelectorAll(".invalid").forEach((box) => {
    box.classList.remove("invalid");
  });
  form.querySelectorAll("small").forEach((item) => {
    item.textContent = "";
  });

  // Clear the previous success message when the form has one.
  const success = form.querySelector(".form-success");
  if (success) success.textContent = "";
}

// Show a success message only on pages that have a success area.
function showSuccessMessage(form, message) {
  const success = form.querySelector(".form-success");
  if (success) success.textContent = message;
}

// Check the password rules used by registration and password reset.
function checkPasswordRules(value) {
  return {
    length:
      value.length >= 8 &&
      value.length <= 64 &&
      new TextEncoder().encode(value).length <= 72,
    upper: /[A-Z]/.test(value),
    lower: /[a-z]/.test(value),
    digit: /\d/.test(value),
    special: /[^A-Za-z0-9\s]/.test(value),
  };
}

// Show password strength based only on the five required password rules.
function updatePasswordStrength(form, value, rules) {
  const passedCount = Object.values(rules).filter(Boolean).length;
  const row = form.querySelector(".strength-row");
  const bar = row.querySelector(".strength-bar");
  const fill = row.querySelector(".strength-fill");
  const label = row.querySelector(".strength-label");
  let strength = "empty";
  let strengthText = "—";

  // An empty field has no strength rating until the user starts typing.
  if (value) {
    if (passedCount <= 2) {
      strength = "weak";
      strengthText = "Weak";
    } else if (passedCount <= 4) {
      strength = "medium";
      strengthText = "Medium";
    } else {
      strength = "strong";
      strengthText = "Strong";
    }
  }

  // Set the meter width from the number of requirements currently satisfied.
  fill.style.width = `${passedCount * 20}%`;

  // Keep the strength state available to the CSS and assistive technology.
  row.dataset.strength = strength;
  bar.setAttribute("aria-valuenow", String(passedCount));

  // Show the rating and exact requirement count beside the meter.
  label.textContent = value
    ? `Strength: ${strengthText} (${passedCount}/5)`
    : "Strength:";
}

// Check the basic email format before asking PHP to process the request.
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Let users show or hide a password without changing its value.
document.querySelectorAll(".eye").forEach((button) => {
  button.addEventListener("click", () => {
    const input = button.previousElementSibling;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.classList.toggle("showing", show);
    button.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
});
