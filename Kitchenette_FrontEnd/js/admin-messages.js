// Tech contact messages: list, search, filter, view and reply.
let messages = null;
const EMPTY = "No matching Tech contact messages found.";

function renderTechContactMessagesTable(list) {
  $("#list").innerHTML = table(["Message ID", "Sender", "Subject", "Date Sent", "Status", "Action"], list.map((m) =>
    [m.message_id, esc(m.sender_name), esc(m.subject), formatDate(m.date_sent), pill(m.status),
      `<button data-id="${m.message_id}">${m.status === "Replied" ? "View" : "Reply"}</button>`]), EMPTY);
}

// Search and status filter work together.
function filterTechContactMessagesByStatus(statusFilter = $("#status").value) {
  // Nothing to filter until PHP has replied.
  if (!messages) return;
  const query = $("#search").value.trim().toLowerCase();
  renderTechContactMessagesTable(messages.filter((m) =>
    (!statusFilter || m.status === statusFilter) && `${m.message_id} ${m.subject} ${m.sender_name}`.toLowerCase().includes(query)));
}

async function getTechContactMessages() {
  messages = (await adminApi("getTechContactMessages")).messages;
  const count = (status) => messages.filter((m) => m.status === status).length;
  $("#counts").innerHTML = `<div>Awaiting Reply<b>${count("Awaiting Reply")}</b></div><div>Replied<b>${count("Replied")}</b></div><div>Total<b>${messages.length}</b></div>`;
  filterTechContactMessagesByStatus();
}

function selectTechContactMessage(message_id, draft = "") {
  const m = messages?.find((item) => item.message_id === message_id);
  if (!m) return;
  const replied = m.status === "Replied";
  const rows = [["Message ID", m.message_id], ["Sender", m.sender_name], ["Email", m.sender_email], ["Subject", m.subject], ["Message", m.message], ["Date Sent", formatDate(m.date_sent)], ["Status", m.status]];
  if (replied) rows.push(["Reply", m.reply_message], ["Replied By", m.replied_by], ["Date Replied", formatDate(m.date_replied)]);
  const form = openModal("Tech Support Message", `<div class="details">${rows.map(([k, v]) => `<p><b>${k}</b>${esc(v)}</p>`).join("")}</div>` + (replied
    ? `<div class="actions"><button type="button" data-cancel>Close</button></div>`
    : `<label>Reply to sender *<span class="field"><textarea name="reply" rows="4" maxlength="2000">${esc(draft)}</textarea></span><small></small></label>${buttons("Send Reply")}`));
  form.querySelector("[data-cancel]").onclick = closeModal;
  if (!replied) form.onsubmit = () => submitMessageReply(message_id, form.elements.reply.value.trim());
}

function submitMessageReply(message_id, reply_message) {
  const form = $("#modal form");
  clearErrors(form);
  if (!reply_message) return showFieldError(form.elements.reply, "ERROR: Reply message is required");
  confirmBox("Confirm Send Reply", "Are you sure you want to send this reply?",
    () => confirmSendReply(message_id, reply_message), () => cancelSendReply(message_id, reply_message));
}

// Go back to the message and keep what was typed.
const cancelSendReply = (message_id, draft) => selectTechContactMessage(message_id, draft);

// PHP saves the reply and calls the Email API; the message stays open if that fails.
async function confirmSendReply(message_id, reply_message) {
  try {
    await adminApi("confirmSendReply", { message_id, reply_message });
  } catch (error) {
    selectTechContactMessage(message_id, reply_message);
    // PHP sends emailFailed when only the email could not be sent.
    return showErrorMessage($("#modal form"), error.result?.emailFailed ? "ERROR: Failed to send reply email" : error.message);
  }
  closeModal();
  await getTechContactMessages();
  notify("SUCCESS: Reply sent successfully.");
}

$("#search").oninput = () => filterTechContactMessagesByStatus();
$("#status").onchange = () => filterTechContactMessagesByStatus();
$("#list").onclick = (event) => {
  if (event.target.dataset.id) selectTechContactMessage(Number(event.target.dataset.id));
};
// A notification link can open one message directly.
load("#list", async () => {
  await getTechContactMessages();
  selectTechContactMessage(Number(new URLSearchParams(location.search).get("id")));
});
