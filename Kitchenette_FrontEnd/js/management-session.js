// Logout and 15-minute idle timeout for the management dashboards.
const logoutButton = document.querySelector("#logout");

async function clickLogout() {
  logoutButton.disabled = true;
  try {
    await requestLogout();
    clearTemporaryData();
    redirectToLogin();
  } catch (error) {
    logoutButton.disabled = false;
    document.querySelector(".form-error").textContent = error.message;
  }
}
logoutButton.addEventListener("click", clickLogout);
startIdleTimer("../", 15 * 60 * 1000, "auth/management-login.html");

// Send visitors without a session back to login. PHP must also protect dashboard data.
KitchenetteAuth.get("session_status.php")
  .then((session) => {
    // Customers (or a session with no role, as in include.js) cannot stay here.
    const isCustomer = !session.role || session.role === "Customer";
    // A dashboard with data-role admits only that role.
    const required = document.body.dataset.role;
    if (session.authenticated !== true || isCustomer || (required && session.role !== required)) redirectToLogin();
  })
  // The endpoint is not built yet, so stay on the page if it cannot be read.
  .catch(() => {});
