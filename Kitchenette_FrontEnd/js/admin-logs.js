// View-only activity and system error logs with search, filters and export.
let logs = null;
let logType = "activity logs";
let shown = [];
const isActivity = () => logType === "activity logs";

const showEmptyState = (message) => { $("#list").innerHTML = `<p class="empty">${message}</p>`; };
const renderActivityLogsTable = (list) => {
  $("#list").innerHTML = table(["Log ID", "User ID", "First Name", "Last Name", "Role", "Activity", "Date & Time"],
    list.map((l) => [l.log_id, l.user_id, esc(l.first_name), esc(l.last_name), pill(l.role_name), esc(l.activity), formatDate(l.logged_at)]), "");
};
const renderSystemErrorLogsTable = (list) => {
  $("#list").innerHTML = table(["Log ID", "Error Type", "Error Message", "Date & Time"],
    list.map((l) => [l.error_id, esc(l.error_type), esc(l.error_message), formatDate(l.logged_at)]), "");
};

// Apply search, time and role (activity only), then redraw.
function updateLogsTable() {
  // Nothing to show until PHP has replied.
  if (!logs) return;
  const all = isActivity() ? logs.activity : logs.errors;
  const query = $("#search").value.trim().toLowerCase();
  const hours = Number($("#time").value);
  const role = isActivity() ? $("#role").value : "";
  shown = all.filter((l) => Object.values(l).join(" ").toLowerCase().includes(query)
    && (!hours || Date.now() - new Date(l.logged_at) <= hours * 3600000)
    && (!role || l.role_name === role));
  if (!all.length) return showEmptyState(isActivity() ? "No activity logs found." : "No system error logs found.");
  if (!shown.length) return showEmptyState("No matching logs found.");
  (isActivity() ? renderActivityLogsTable : renderSystemErrorLogsTable)(shown);
}
const searchLogs = () => updateLogsTable();
const filterLogsByTime = () => updateLogsTable();

function selectLogType(type) {
  logType = type;
  document.querySelectorAll("[data-type]").forEach((b) => b.classList.toggle("primary", b.dataset.type === type));
  $("#role").hidden = !isActivity();
  updateLogsTable();
}

// Save the displayed rows as a CSV file.
function downloadExportFile(file_name, rows) {
  // The leading quote stops spreadsheets from running a value as a formula.
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const csv = [Object.keys(rows[0]), ...rows.map(Object.values)].map((r) => r.map(cell).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
  link.download = file_name;
  link.click();
  URL.revokeObjectURL(link.href);
}
function exportLogs() {
  if (!shown.length) return showEmptyState("No logs to export.");
  downloadExportFile(`${logType.replace(" ", "_")}.csv`, shown);
}

document.querySelectorAll("[data-type]").forEach((b) => { b.onclick = () => selectLogType(b.dataset.type); });
$("#search").oninput = searchLogs;
$("#time").onchange = filterLogsByTime;
$("#role").onchange = updateLogsTable;
$("#export").onclick = exportLogs;

async function viewLogsPage() {
  logs = await adminApi("getLogs");
  selectLogType(new URLSearchParams(location.search).get("type") === "error" ? "error logs" : "activity logs");
}
load("#list", viewLogsPage);
