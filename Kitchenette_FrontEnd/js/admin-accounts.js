// View, search, create, edit and delete accounts.
let accounts = null;
let countdown;
const find = (id) => accounts.find((a) => a.user_id === id);
const fullName = (a) => `${a.first_name} ${a.last_name}`;

function updateAccountsTable(list) {
  $("#list").innerHTML = table(["User ID", "Full Name", "Email", "Contact No.", "Role", "Actions"], list.map((a) =>
    [a.user_id, esc(fullName(a)), esc(a.email), esc(a.contact_number), pill(a.role_name),
      // The System Admin edits their own details on the Profile page.
      `${a.role_name === "System Admin" ? "" : `<button class="text-btn" data-edit="${a.user_id}">✎ Edit</button> `}<button class="text-btn danger" data-delete="${a.user_id}">🗑 Delete</button>`]), "No matching accounts found.");
}
// Search and role filter work together.
function searchAccounts() {
  const query = $("#search").value.trim().toLowerCase();
  const role = $("#role").value;
  // Nothing to filter until PHP has replied.
  if (!accounts) return;
  updateAccountsTable(accounts.filter((a) => (!role || a.role_name === role) && `${a.user_id} ${fullName(a)} ${a.email}`.toLowerCase().includes(query)));
}
const filterAccountsByRole = () => searchAccounts();
const showAccountsTable = searchAccounts;

async function viewManageAccountsPage() {
  accounts = (await adminApi("getAccounts")).accounts;
  showAccountsTable();
}
async function showSuccessAndRefreshTable(message) {
  closeModal();
  await load("#list", viewManageAccountsPage);
  notify(message);
}

function selectRoleToCreate() {
  const form = openModal("Create Account", `<p>Select the new account's role.</p>
    <div class="actions"><button type="button" data-cancel>Cancel</button><button type="button">Owner</button><button type="button">Event Organizer</button></div>`);
  form.querySelectorAll("button").forEach((b) => {
    b.onclick = () => (b.hasAttribute("data-cancel") ? closeModal() : showCreateAccountForm({ role_name: b.textContent }));
  });
}
function showCreateAccountForm(values) {
  const form = openModal(`Create ${values.role_name}`, field("first_name", "First Name") + field("last_name", "Last Name")
    + field("email", "Email", "", "email") + field("contact_number", "Contact Number")
    + field("password", "Password", "", "password") + field("confirm_password", "Confirm Password", "", "password") + buttons("Send Verification Code"));
  form.querySelector("[data-cancel]").onclick = cancelCreateAccount;
  form.onsubmit = () => submitCreateAccount(form, values.role_name);
}

// Shared by create and edit: every field filled, valid names and number.
function showValidationErrors(form) {
  clearErrors(form);
  let valid = true;
  form.querySelectorAll("input").forEach((input) => {
    const value = input.value.trim();
    let error = "";
    if (!value) error = "This field is required.";
    else if (input.name.endsWith("_name") && !isName(value)) error = "Use letters only.";
    else if (input.name === "contact_number" && !isContact(value)) error = "Use 11 digits starting with 09.";
    else if (input.name === "email" && !isEmail(value)) error = "Enter a valid email address.";
    if (error) {
      showFieldError(input, error);
      valid = false;
    }
  });
  return valid;
}

function submitCreateAccount(form, role_name) {
  if (!showValidationErrors(form)) return;
  const account = { role_name, ...formData(form) };
  const { password, confirm_password } = form.elements;
  if (!Object.values(checkPasswordRules(password.value)).every(Boolean)) return showFieldError(password, "Use 8+ characters with upper, lower, number and symbol.");
  if (password.value !== confirm_password.value) return showFieldError(password, "Passwords do not match.");
  delete account.confirm_password;
  run(form, async () => {
    const result = await adminApi("sendOtpEmail", { email: account.email, purpose: "ACCOUNT_CREATION" });
    if (result.errors) return showFieldError(form.elements.email, result.errors.email);
    showOtpPrompt(account, result.flowToken);
  });
}
function showOtpPrompt(account, flowToken) {
  const form = openModal("Verify Email", `<p>Enter the 6-digit code sent to ${esc(account.email)}. It expires in 5 minutes.</p>` + field("otp", "Verification Code") + buttons("Verify"));
  form.querySelector("[data-cancel]").onclick = cancelCreateAccount;
  form.onsubmit = () => submitOtp(form, account, flowToken);
}
function submitOtp(form, account, flowToken) {
  clearErrors(form);
  const otp = form.elements.otp.value.trim();
  if (!/^\d{6}$/.test(otp)) return showFieldError(form.elements.otp, "Enter the 6-digit code.");
  run(form, async () => {
    const result = await adminApi("submitOtp", { email: account.email, otp, flowToken });
    if (result.errors) return showFieldError(form.elements.otp, result.errors.otp);
    showCreateAccountConfirmation(account, flowToken);
  });
}
const showCreateAccountConfirmation = (account, flowToken) => confirmBox("Confirm Account Creation",
  `Create the ${account.role_name} account for ${esc(fullName(account))}?`, () => confirmCreateAccount(account, flowToken), cancelCreateAccount);
const cancelCreateAccount = () => closeModal();
async function confirmCreateAccount(account, flowToken) {
  await adminApi("saveAccount", { account, flowToken });
  await showSuccessAndRefreshTable("Account created.");
}

const selectAccountToEdit = (user_id) => showEditAccountForm(find(user_id));
function showEditAccountForm(a) {
  const form = openModal(`Edit Account #${a.user_id}`, field("first_name", "First Name", a.first_name) + field("last_name", "Last Name", a.last_name)
    + field("contact_number", "Contact Number", a.contact_number) + buttons("Save Changes"));
  form.querySelector("[data-cancel]").onclick = cancelSaveChanges;
  form.onsubmit = () => submitEditAccount(form, a.user_id);
}
function submitEditAccount(form, user_id) {
  if (!showValidationErrors(form)) return;
  const changes = formData(form);
  showSaveConfirmation(user_id, changes);
}
const showSaveConfirmation = (user_id, changes) => confirmBox("Save Changes", "Are you sure you want to save changes?",
  () => confirmEditAccount(user_id, changes), cancelSaveChanges);
const cancelSaveChanges = () => closeModal();
async function confirmEditAccount(user_id, changes) {
  await adminApi("confirmEditAccount", { user_id, changes });
  await showSuccessAndRefreshTable("Account updated.");
}

// Deletion rules. PHP must check them again.
function requestAccountDeletion(user_id) {
  const a = find(user_id);
  const onlyOne = accounts.filter((x) => x.role_name === a.role_name).length === 1;
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 3);
  let reason = "";
  if (a.role_name === "System Admin") reason = "System Admin account cannot be deleted";
  else if (a.role_name === "Owner" && onlyOne) reason = "at least one owner account must remain";
  else if (a.role_name === "Event Organizer" && onlyOne) reason = "at least one event organizer account must remain";
  else if (a.role_name === "Customer" && !(new Date(a.last_login_at || a.created_at) <= limit)) reason = "customer account must be inactive for at least 3 years";
  if (reason) {
    const form = openModal("Delete Blocked", `<div class="actions"><button type="button" data-cancel>Close</button></div>`);
    form.querySelector("[data-cancel]").onclick = closeModal;
    return showErrorMessage(form, reason);
  }
  showDeleteConfirmationModal(a, true, 10);
}

// The delete button stays disabled for the countdown.
function showDeleteConfirmationModal(a, deleteButtonDisabled, countdownSeconds) {
  const form = openModal("Delete Account", `<p>${esc(fullName(a))} (${a.role_name}). This cannot be undone.</p><p id="timer"></p>${buttons("Delete Account")}`);
  const button = form.querySelector(".primary");
  button.disabled = deleteButtonDisabled;
  let left = countdownSeconds;
  const tick = () => {
    $("#timer").textContent = left > 0 ? `Please wait ${left} seconds.` : "You can now confirm.";
    button.disabled = left > 0;
    if (left-- <= 0) clearInterval(countdown);
  };
  tick();
  countdown = setInterval(tick, 1000);
  form.querySelector("[data-cancel]").onclick = cancelAccountDeletion;
  form.onsubmit = () => run(form, () => confirmAccountDeletion(a.user_id));
}
const cancelAccountDeletion = () => closeModal();
// PHP removes personal information for customers and deletes staff accounts.
async function confirmAccountDeletion(user_id) {
  await adminApi("confirmAccountDeletion", { user_id });
  await showSuccessAndRefreshTable("Account deleted.");
}
// Stop the timer however the popup is closed, including the Esc key.
$("#modal").addEventListener("close", () => clearInterval(countdown));

$("#search").oninput = searchAccounts;
$("#role").onchange = filterAccountsByRole;
$("#create").onclick = selectRoleToCreate;
$("#list").onclick = (event) => {
  const { edit, delete: remove } = event.target.dataset;
  if (edit) selectAccountToEdit(Number(edit));
  if (remove) requestAccountDeletion(Number(remove));
};
load("#list", viewManageAccountsPage);
