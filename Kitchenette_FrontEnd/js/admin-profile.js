// The System Admin's own profile and password.
let profile;

function showProfile() {
  const rows = [["First Name", profile.first_name], ["Last Name", profile.last_name], ["Email Address", profile.email], ["Contact Number", profile.contact_number], ["Role", "System Admin"]];
  const item = (label, value) => `<p><b>${label}</b>${esc(value)}</p>`;
  $("#content").innerHTML = `
    <section class="profile">
      <header><div><h2>${esc(`${profile.first_name} ${profile.last_name}`)}</h2><p>System Admin Account</p></div><button id="edit" class="primary">Edit Profile</button></header>
      <div class="details">${item("First Name", rows[0][1])}${item("Last Name", rows[1][1])}${item("Email Address", rows[2][1])}${item("Contact Number", rows[3][1])}</div>
      <p class="role"><b>Role</b> ${pill("System Admin")}</p>
    </section>
    <section class="profile"><header><div><h2>Password</h2><p>Update your password to keep your account secure.</p></div><button id="password">Change Password</button></header></section>`;
  $("#edit").onclick = () => showEditProfilePage();
  $("#password").onclick = () => showChangePasswordForm();
}
async function viewProfile() {
  profile = (await adminApi("viewProfile")).profile;
  showProfile();
}

// Also reopened with the typed values when saving is cancelled. Email cannot change.
function showEditProfilePage(values = profile) {
  const form = openModal("Edit Profile", field("first_name", "First Name", values.first_name) + field("last_name", "Last Name", values.last_name)
    + field("contact_number", "Contact Number", values.contact_number) + `<p>Email: ${esc(profile.email)}</p>` + buttons("Save Changes"));
  form.querySelector("[data-cancel]").onclick = closeModal;
  form.onsubmit = () => submitProfileChanges(form);
}

function showValidationErrors(form) {
  clearErrors(form);
  const empty = [...form.querySelectorAll("input")].filter((input) => !input.value.trim());
  empty.forEach((input) => showFieldError(input, "This field is required."));
  return empty.length === 0;
}

function submitProfileChanges(form) {
  if (!showValidationErrors(form)) return;
  const changes = formData(form);
  const { first_name, last_name, contact_number } = form.elements;
  const bad = [first_name, last_name].filter((input) => !isName(input.value.trim()));
  bad.forEach((input) => showFieldError(input, "Use letters only."));
  if (!isContact(contact_number.value)) showFieldError(contact_number, "Use 09XXXXXXXXX or +639XXXXXXXXX.");
  if (bad.length || !isContact(contact_number.value)) return;
  showSaveConfirmation(changes);
}
const showSaveConfirmation = (changes) => confirmBox("Save Changes", "Are you sure you want to save changes?",
  () => confirmSaveChanges(changes), () => cancelSaveChanges(changes));
const cancelSaveChanges = (changes) => showEditProfilePage(changes);
async function confirmSaveChanges(changes) {
  await adminApi("confirmSaveChanges", { changes });
  closeModal();
  await load("#content", viewProfile);
  notify("Profile updated.");
}

function showChangePasswordForm(values = {}) {
  const form = openModal("Change Password", field("current_password", "Current Password", values.current_password, "password")
    + field("new_password", "New Password", values.new_password, "password") + `<ul class="rules"></ul>`
    + field("confirm_password", "Confirm New Password", values.confirm_password, "password") + buttons("Change Password"));
  // Live password checklist.
  const showRules = () => {
    const rules = checkPasswordRules(form.elements.new_password.value);
    const names = { length: "At least 8 characters", upper: "Uppercase letter", lower: "Lowercase letter", digit: "Number", special: "Symbol" };
    form.querySelector(".rules").innerHTML = Object.keys(names).map((k) => `<li>${rules[k] ? "✓" : "○"} ${names[k]}</li>`).join("");
  };
  form.elements.new_password.oninput = showRules;
  showRules();
  form.querySelector("[data-cancel]").onclick = closeModal;
  form.onsubmit = () => submitPasswordChange(form);
}

function submitPasswordChange(form) {
  if (!showValidationErrors(form)) return;
  const values = formData(form);
  if (!Object.values(checkPasswordRules(values.new_password)).every(Boolean)) return showFieldError(form.elements.new_password, "Follow all the password rules.");
  if (values.new_password !== values.confirm_password) return showFieldError(form.elements.new_password, "Passwords do not match.");
  showPasswordConfirmation(values);
}
const showPasswordConfirmation = (values) => confirmBox("Change Password", "Are you sure you want to change your password?",
  () => confirmPasswordChange(values), () => cancelPasswordChange(values));
const cancelPasswordChange = (values) => showChangePasswordForm(values);

// PHP checks the current password and ends every session.
async function confirmPasswordChange(values) {
  const result = await adminApi("confirmPasswordChange", values);
  if (result.errors) {
    showChangePasswordForm(values);
    return showFieldError($("#modal [name=current_password]"), result.errors.current_password || result.errors.new_password);
  }
  closeModal();
  notify("Password changed. You will be logged out of all devices.");
  setTimeout(redirectToLogin, 2000);
}
load("#content", viewProfile);
