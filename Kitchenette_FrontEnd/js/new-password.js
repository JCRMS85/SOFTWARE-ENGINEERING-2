const form = document.querySelector("#password-form"); // the form
const { new_password: password, confirm_password: confirm } = form.elements; // two boxes
const popup = document.querySelector("#confirm"); // confirmation popup

function checkRules() {
  // tick the checklist
  const value = password.value; // typed password
  const rules = {
    // each rule true or false
    length: value.length >= 8 && new TextEncoder().encode(value).length <= 72, // size (bcrypt limit)
    cases: /[A-Z]/.test(value) && /[a-z]/.test(value), // capital and small
    digit: /\d/.test(value), // number
    special: /[^A-Za-z0-9\s]/.test(value), // symbol
    match: value !== "" && value === confirm.value, // both the same
  };
  for (const [name, met] of Object.entries(rules))
    form.querySelector(`[data-rule="${name}"]`).classList.toggle("met", met); // tick
  return rules; // results
}

const submit = form.querySelector(".submit-btn");
if (sessionStorage.getItem("resetToken"))
  showSuccess(form, "Code verified. Enter your new password.");
if (!sessionStorage.getItem("resetToken")) {
  // opened without verifying a code
  showMessage(
    form,
    "Your reset session has ended. Go to Forgot Password and start again.",
  );
  submit.disabled = true;
}

form.addEventListener("input", checkRules); // update while typing

form.addEventListener("submit", (event) => {
  // Reset Password clicked
  event.preventDefault(); // no page reload
  clearErrors(form); // start clean
  const { match, ...policy } = checkRules(); // get results
  const strong = Object.values(policy).every(Boolean); // all rules met?
  if (!strong) showFieldError(password, "Follow all the password rules."); // weak
  if (!match) showFieldError(confirm, "Passwords do not match."); // different
  if (strong && match) popup.showModal(); // ask to confirm
});

document
  .querySelector("#cancel")
  .addEventListener("click", () => popup.close()); // Cancel

document.querySelector("#yes").addEventListener("click", async () => {
  // Confirm Reset
  popup.close(); // hide popup
  submit.disabled = true; // stop a second request
  try {
    const { ok, result } = await sendToServer("password_reset.php", {
      action: "resetPassword",
      flowToken: sessionStorage.getItem("resetToken"),
      new_password: password.value,
      confirm_password: confirm.value,
    }); // send
    submit.disabled = false;
    if (!ok)
      return showMessage(
        form,
        result.message || "Password could not be changed.",
      ); // error
    sessionStorage.removeItem("resetToken"); // finished
    localStorage.removeItem("lockedUntil"); // a password reset clears the lock
    form.hidden = true; // hide the form
    document.querySelector(".done").hidden = false; // show success
  } catch {
    submit.disabled = false;
    showMessage(form, "Password reset is temporarily unavailable."); // server problem
  }
});
