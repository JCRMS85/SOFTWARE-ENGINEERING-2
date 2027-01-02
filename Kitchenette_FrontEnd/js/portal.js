// Password reset pages are shared, so remember which login the user came from.
if (location.pathname.endsWith("forgot-password.html")) {
  const management = new URLSearchParams(location.search).get("portal") === "management";
  if (management) sessionStorage.setItem("portal", "management");
  else sessionStorage.removeItem("portal");
}

// Point the title and "Back to Login" links at the management page.
if (sessionStorage.getItem("portal") === "management") {
  document.querySelector(".card-head p").textContent = "Management Login";
  document.querySelectorAll('a[href="login_customer.html"]').forEach((link) => {
    link.href = "kitchen_&_management_portal.html";
  });
}
// Management pages have no public header or footer.
if (sessionStorage.getItem("portal") === "management") document.querySelectorAll("[data-include]").forEach((box) => box.remove());
