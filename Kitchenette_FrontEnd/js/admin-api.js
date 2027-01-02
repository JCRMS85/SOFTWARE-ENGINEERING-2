// All System Admin data comes from PHP through this one function.
async function adminApi(action, data = {}) {
  // post() already reports connection errors and invalid replies.
  const { ok, result } = await KitchenetteAuth.post("admin.php", { action, ...data });

  // These forms show PHP's field errors under their inputs.
  const showsFieldErrors = ["sendOtpEmail", "submitOtp", "confirmPasswordChange"].includes(action);
  if (showsFieldErrors && result.errors) return result;

  // Only an explicit success counts, so a broken endpoint never looks successful.
  if (!ok || result.success !== true) {
    const error = new Error(result.message || Object.values(result.errors || {})[0] || "The request failed.");
    error.result = result;
    throw error;
  }

  // Each read action must return its data.
  const expected = { getAccounts: ["accounts"], getTechContactMessages: ["messages"], getLogs: ["activity", "errors"], getNotifications: ["notifications"] };
  if ((expected[action] || []).some((key) => !Array.isArray(result[key])) || (action === "viewProfile" && !result.profile)
    || (action === "sendOtpEmail" && !result.flowToken)) {
    throw new Error("The server returned incomplete data.");
  }

  // PHP may send numbers as text, so convert IDs and true/false flags.
  [result.accounts, result.messages, result.activity, result.errors, result.notifications].forEach((list) => {
    if (!Array.isArray(list)) return;
    list.forEach((row) => {
      ["user_id", "message_id", "log_id", "error_id", "id"].forEach((key) => { if (key in row) row[key] = Number(row[key]); });
      ["read", "alert"].forEach((key) => { if (key in row) row[key] = row[key] === true || Number(row[key]) === 1; });
    });
  });
  return result;
}
