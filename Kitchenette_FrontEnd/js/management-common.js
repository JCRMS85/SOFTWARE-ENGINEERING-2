// Redirects shared by the management pages.
const MANAGEMENT_LOGIN = "../auth/kitchen_&_management_portal.html";

// Return to the management login page, with an optional reason.
function redirectToLogin(query = "") {
  location.assign(MANAGEMENT_LOGIN + query);
}

// Open the dashboard that PHP chose for this role. Returns false if it cannot.
function redirectToDashboard(result) {
  if (!result.redirectUrl) return false;
  const next = new URL(result.redirectUrl, location.href);
  // Never follow a redirect to another website.
  if (next.origin !== location.origin) return false;
  // Start the idle timer.
  localStorage.setItem("customerLastActive", Date.now());
  location.assign(next.href);
  return true;
}
