// Sidebar, notification bell, popup and helpers shared by all System Admin pages.
const $ = (selector) => document.querySelector(selector);
// Escape data before putting it into HTML.
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const formatDate = (iso) => new Date(iso).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
const isName = (value) => /^[\p{L} .'-]{1,100}$/u.test(value);
// 11 digits starting with 09, as stored (SDD: VARCHAR(11)). Spaces and dashes are removed.
const cleanContact = (value) => value.replace(/[\s-]/g, "");
const isContact = (value) => /^09\d{9}$/.test(cleanContact(value));
// Send trimmed values to PHP. Passwords are never changed.
const formData = (form) => Object.fromEntries([...new FormData(form)].map(([name, value]) =>
  [name, name.includes("password") ? value : name === "contact_number" ? cleanContact(value) : value.trim()]));

// Small line icons (24x24 paths).
const icons = {
  dashboard: "M4 4h6v8H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 16h6v4H4z",
  accounts: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.500 20c0-7 13-7 13 0zM16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c3 .500 4 2.500 4 5.500h-3",
  logs: "M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4l3 2",
  messages: "M3 5h18v14H3zM3 6l9 7 9-7",
  profile: "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c0-7 14-7 14 0z",
  logout: "M14 4H5v16h9M10 12h11m-4-4 4 4-4 4",
  bell: "M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4",
  warning: "M12 4 2.500 20h19zM12 10v4m0 3v.100",
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
// Colored label for a status or role.
const pill = (text) => `<span class="pill ${esc(String(text).toLowerCase().replace(/\s+/g, "-"))}">${esc(text)}</span>`;

// Sidebar order required for every System Admin page.
const links = [["dashboard", "Dashboard"], ["accounts", "Manage Accounts"], ["logs", "View Activity Logs"], ["messages", "Manage Contact Messages"], ["profile", "Profile"]];
document.body.insertAdjacentHTML("afterbegin", `
  <aside class="sidebar">
    <div class="brand">
      <img src="../images/kitchenette_logo.jpg" alt="Kuya Jay's Kitchenette logo">
      <div><strong>Kuya Jay's</strong><span>System Admin</span></div>
      <button type="button" id="menu" aria-label="Open menu" aria-expanded="false">☰</button>
    </div>
    <div class="menu">
      <nav>${links.map(([page, text]) => `<a href="${page}.html" class="${document.body.dataset.page === page ? "active" : ""}">${icon(page)}${text}</a>`).join("")}</nav>
      <div class="user"><strong id="user-name"></strong><span>System Admin Account</span></div>
      <button type="button" id="logout">${icon("logout")}Logout</button>
      <p class="form-error"></p>
    </div>
  </aside>
  <button type="button" id="bell" aria-label="Notifications">${icon("bell")}<span id="badge" hidden></span></button>
  <div id="notifications" hidden></div>
  <dialog id="modal"></dialog>`);
$("main").insertAdjacentHTML("afterbegin", `<div id="page-msg" role="status"><p class="form-success"></p><p class="form-error"></p></div>`);
// Phones: show or hide the menu.
$("#menu").onclick = () => $("#menu").setAttribute("aria-expanded", $(".sidebar").classList.toggle("open"));
// Show the signed-in name under the menu; it stays blank if PHP is unavailable.
adminApi("viewProfile")
  .then(({ profile }) => { $("#user-name").textContent = `${profile.first_name} ${profile.last_name}`; })
  .catch(() => {});

// Replace the old page message with a new one.
function notify(message, isError) {
  clearErrors($("#page-msg"));
  (isError ? showErrorMessage : showSuccessMessage)($("#page-msg"), message);
}

// One popup is reused for every form and confirmation.
function openModal(title, html) {
  $("#modal").innerHTML = `<form novalidate><h2>${title}</h2><p class="form-error"></p>${html}</form>`;
  if (!$("#modal").open) $("#modal").showModal();
  const form = $("#modal form");
  form.addEventListener("submit", (event) => event.preventDefault());
  return form;
}
const closeModal = () => $("#modal").close();

// One labelled input, matching showFieldError() in form-helpers.js.
const field = (name, label, value = "", type = "text") =>
  `<label>${label} *<span class="field"><input name="${name}" type="${type}" value="${esc(value)}" maxlength="${type === "password" ? 64 : 100}"></span><small></small></label>`;
const buttons = (okText) => `<div class="actions"><button type="button" data-cancel>Cancel</button><button type="submit" class="primary">${okText}</button></div>`;

// Run an action once, block double clicks and show any server error.
async function run(form, task) {
  const button = form.querySelector(".primary");
  if (button) button.disabled = true;
  try {
    await task();
  } catch (error) {
    showErrorMessage(form, error.message);
  }
  if (button) button.disabled = false;
}

// Yes/no question used before saving, sending or changing anything.
function confirmBox(title, question, onConfirm, onCancel = closeModal) {
  const form = openModal(title, `<p>${question}</p>${buttons("Confirm")}`);
  form.querySelector("[data-cancel]").onclick = onCancel;
  form.onsubmit = () => run(form, onConfirm);
}

// Build a table, or the empty message when there are no rows.
const table = (headings, rows, empty) => rows.length
  ? `<div class="scroll"><table><thead><tr>${headings.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
  : `<div class="state empty"><p>${empty}</p></div>`;

// Show "Loading…" while a request runs, or the error with a Retry button.
async function load(selector, task) {
  const box = $(selector);
  box.innerHTML = '<div class="state empty"><p>Loading…</p></div>';
  try {
    await task();
  } catch (error) {
    box.innerHTML = `<div class="state empty error"><strong>Couldn't load this data</strong><p>${esc(error.message)}</p><button type="button">Retry</button></div>`;
    // Stop here so the click does not reach other handlers.
    box.querySelector("button").onclick = (event) => {
      event.stopPropagation();
      load(selector, task);
    };
  }
}

// Newest first; opening one marks it as read and goes to its page.
let notices = [];
async function loadNotifications() {
  notices = (await adminApi("getNotifications")).notifications.sort((a, b) => String(b.created_at).localeCompare(a.created_at));
  const unread = notices.filter((n) => !n.read).length;
  $("#badge").textContent = unread;
  $("#badge").hidden = !unread;
  // "5 min ago" or "2 hr ago".
  const since = (date) => {
    const minutes = Math.max(1, Math.round((Date.now() - new Date(date)) / 60000));
    return minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} hr ago`;
  };
  $("#notifications").innerHTML = `<header><h2>Notifications</h2><span class="pill">${unread} unread</span><button type="button" data-all>Mark All as Read</button></header>` + (notices.map((n) =>
    `<button type="button" data-id="${n.id}" class="notice ${n.read ? "" : "unread"} ${n.alert ? "alert" : ""}">${icon(n.alert ? "warning" : "messages")}<span><b>${esc(n.title)}</b>${esc(n.description)}</span><small>${since(n.created_at)}</small></button>`).join("") || '<p class="state">No notifications.</p>');
}
$("#bell").onclick = () => { $("#notifications").hidden = !$("#notifications").hidden; };
$("#notifications").onclick = async (event) => {
  const item = event.target.closest("button");
  if (!item) return;
  const id = Number(item.dataset.id) || null;
  // The Retry button has no notification ID and no "data-all".
  if (!id && !("all" in item.dataset)) return;
  try {
    await adminApi("markNotificationRead", { id });
  } catch (error) {
    return notify(error.message, true);
  }
  if (!id) return load("#notifications", loadNotifications);
  // Only open pages inside the System Admin folder.
  const page = notices.find((n) => n.id === id).page;
  if (/^[a-z]+\.html(\?[\w=&-]*)?$/.test(page)) location.assign(page);
};
load("#notifications", loadNotifications);

// Only the System Admin may stay here. PHP must enforce this too.
KitchenetteAuth.get("session_status.php")
  .then((session) => { if (session.role !== "System Admin") redirectToLogin(); })
  .catch(() => {});
