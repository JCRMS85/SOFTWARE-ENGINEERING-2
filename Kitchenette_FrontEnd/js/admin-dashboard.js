// Summary cards and the latest messages, accounts and activity.
async function showDashboard() {
  const [{ messages }, { accounts }, { activity }] = await Promise.all([adminApi("getTechContactMessages"), adminApi("getAccounts"), adminApi("getLogs")]);
  const open = messages.filter((m) => m.status === "Awaiting Reply").length;
  const lastDay = activity.filter((l) => Date.now() - new Date(l.logged_at) <= 24 * 3600000).length;
  // One panel with a heading, a "View All" link and a table.
  const panel = (title, note, page, body) => `<section class="panel"><header><div><h2>${title}</h2><p>${note}</p></div><a href="${page}">View All →</a></header>${body}</section>`;
  $("#content").innerHTML = `
    <div class="cards"><div>Open Tech Tickets${icon("messages")}<b>${open}</b></div><div>Accounts${icon("accounts")}<b>${accounts.length}</b></div><div>Logged Events (24h)${icon("logs")}<b>${lastDay}</b></div></div>
    ${panel("Tech Contact Messages Summary", "Latest technical support tickets.", "messages.html", table(["Message ID", "Subject", "Date Sent", "Status"], messages.slice(0, 3).map((m) => [m.message_id, esc(m.subject), formatDate(m.sent_at), pill(m.status)]), "No messages."))}
    <div class="split">
      ${panel("Manage Accounts", "Account roles.", "accounts.html", table(["Account", "Role"], accounts.slice(0, 3).map((a) => [esc(`${a.first_name} ${a.last_name}`), pill(a.role_name)]), "No accounts."))}
      ${panel("View Activity Logs", "Most recent audit entries.", "logs.html", table(["User", "Activity", "Date"], activity.slice(0, 3).map((l) => [esc(`${l.first_name} ${l.last_name}`), esc(l.activity), formatDate(l.logged_at)]), "No activity logs found."))}
    </div>`;
}
load("#content", showDashboard);
