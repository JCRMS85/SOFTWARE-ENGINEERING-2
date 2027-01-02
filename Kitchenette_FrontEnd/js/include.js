// A customer is logged out after 30 minutes without activity (SDD 1.1.8).
const IDLE_LIMIT = 30 * 60 * 1000;
// Only the time of the last activity is saved here, shared by all open tabs.
const IDLE_KEY = "customerLastActive";

// Remove temporary verification and password-reset details from this tab.
function clearTemporaryData() {
  ["loginFlowToken", "loginEmail", "registrationFlowToken", "registrationEmail", "resetToken", "resetEmail"].forEach(
    (key) => sessionStorage.removeItem(key),
  );
  localStorage.removeItem(IDLE_KEY);
}

// Ask PHP to destroy the session.
async function requestLogout() {
  const { ok, result } = await KitchenetteAuth.post("logout.php", { action: "logout" });
  if (!ok) throw new Error(result.message || "Logout could not be completed.");
}

// Watch for inactivity and log the customer out when the limit is reached.
function startIdleTimer(base, limit = IDLE_LIMIT, loginPage = "auth/login_customer.html") {
  let ended = false;

  async function checkIdle() {
    const last = Number(localStorage.getItem(IDLE_KEY));
    if (ended) return;
    if (!last) {
      // Another tab already logged out, so this tab goes to Login too.
      ended = true;
      location.assign(base + loginPage);
      return;
    }
    if (Date.now() - last < limit) return;

    ended = true;
    try {
      await requestLogout();
    } catch {
      // PHP also expires the session by itself, so still leave this page.
    }
    clearTemporaryData();
    location.assign(base + loginPage + "?timeout=1");
  }

  // Any click, key, touch or scroll counts as activity.
  function markActive() {
    checkIdle(); // first check whether it is already too late
    if (!ended) localStorage.setItem(IDLE_KEY, Date.now());
  }

  if (!localStorage.getItem(IDLE_KEY)) localStorage.setItem(IDLE_KEY, Date.now());
  checkIdle(); // covers a page opened after a long break
  ["pointerdown", "keydown", "scroll", "touchstart"].forEach((name) =>
    addEventListener(name, markActive, { passive: true }),
  );
  setInterval(checkIdle, 10000); // check every 10 seconds
}

// Ask PHP whether the current browser has a valid server session.
async function updateAccountLink(header, base) {
  try {
    // Use the server session, not browser storage, to decide who is logged in.
    const session = await KitchenetteAuth.get("session_status.php");
    if (session.authenticated !== true) {
      localStorage.removeItem(IDLE_KEY);
      return;
    }

    // Swap the Login button for the profile icon and its dropdown.
    const menu = header.querySelector(".account-menu");
    header.querySelector(".login-btn").hidden = true;
    menu.hidden = false;

    // textContent shows the name and email safely, as plain text.
    menu.querySelector(".account-name").textContent = session.name || "";
    menu.querySelector(".account-email").textContent = session.email || "";

    const isCustomer = !session.role || session.role === "Customer";
    menu.querySelectorAll("[data-customer]").forEach((link) => {
      link.hidden = !isCustomer;
    });

    const button = menu.querySelector(".logout-btn");
    const status = menu.querySelector(".logout-status");
    async function clickLogout() {
      button.disabled = true; // ignore a second click
      button.textContent = "Logging out...";
      status.textContent = "";

      try {
        await requestLogout();
        clearTemporaryData();
        // Return to the matching login only after PHP confirms logout.
        location.assign(base + (isCustomer ? "auth/login_customer.html" : "auth/kitchen_&_management_portal.html"));
      } catch (error) {
        // Keep the page open and allow another try.
        button.disabled = false;
        button.textContent = "Logout";
        status.textContent = error.message || "Could not reach the server. Try again.";
      }
    }
    button.addEventListener("click", clickLogout);

    // Hide guest-only items when the server confirms an active session.
    document.querySelectorAll("[data-guest]").forEach((item) => {
      item.hidden = true;
    });

    // Management roles time out after 15 minutes, customers after 30.
    if (isCustomer) startIdleTimer(base);
    else startIdleTimer(base, 15 * 60 * 1000, "auth/kitchen_&_management_portal.html");
  } catch {
    // Keep the public Login link when the session service is not available.
  }
}

// Load the shared header and footer on this page.
document.querySelectorAll("[data-include]").forEach(async (box) => {
  const base = box.dataset.base || "";

  try {
    // Load the selected shared HTML file.
    const response = await fetch(`${base}includes/${box.dataset.include}.html`, {
      cache: "no-cache", // always use the newest header and footer
    });
    if (!response.ok) return;

    const part = document.createElement("template");
    part.innerHTML = await response.text();

    // Fix links and image paths for pages inside subfolders.
    part.content.querySelectorAll("a[href], img[src]").forEach((element) => {
      const attribute = element.tagName === "A" ? "href" : "src";
      const path = element.getAttribute(attribute);

      if (!/^(#|https?:|mailto:|tel:)/i.test(path)) {
        element.setAttribute(attribute, base + path);
      }

      // Mark the current page in the shared navigation.
      const currentPage = location.pathname.replace(/\/$/, "/index.html");
      if (
        element.tagName === "A" &&
        new URL(element.getAttribute("href"), location.href).pathname === currentPage
      ) {
        element.setAttribute("aria-current", "page");
      }
    });

    // Check the server session before changing the Login link to Logout.
    if (box.dataset.include === "header") {
      await updateAccountLink(part.content, base);
    }

    box.replaceWith(part.content);
  } catch {
    // Leave the rest of the page usable if a shared include cannot be loaded.
  }
});

// Open or close the mobile and tablet navigation drawer.
function setNavOpen(open, restoreFocus = false) {
  const nav = document.querySelector(".site-header nav");
  const button = document.querySelector(".menu-btn");
  const backdrop = document.querySelector(".nav-backdrop");
  if (!nav || !button) return;

  nav.classList.toggle("open", open);
  backdrop?.classList.toggle("open", open);
  document.body.classList.toggle("nav-open", open);
  button.setAttribute("aria-expanded", String(open));

  if (open) {
    nav.querySelector(".drawer-close")?.focus();
  } else if (restoreFocus) {
    button.focus();
  }
}

// Handle navigation buttons after the shared header has loaded.
document.addEventListener("click", (event) => {
  if (event.target.closest(".menu-btn")) {
    const nav = document.querySelector(".site-header nav");
    const isOpen = Boolean(nav?.classList.contains("open"));
    setNavOpen(!isOpen, isOpen);
    return;
  }

  if (event.target.closest(".drawer-close, .nav-backdrop")) {
    setNavOpen(false, true);
    return;
  }

  if (event.target.closest(".site-header nav a")) {
    if (document.querySelector(".site-header nav.open")) setNavOpen(false);
  }
});

// Close the drawer with Escape.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.querySelector(".site-header nav.open")) {
    setNavOpen(false, true);
  }
});

// Close the drawer when the screen becomes wide enough for the full navigation.
matchMedia("(min-width: 1024px)").addEventListener("change", (event) => {
  if (event.matches) setNavOpen(false);
});

// Close the profile dropdown when clicking outside it or pressing Escape.
document.addEventListener("click", (event) => {
  const menu = document.querySelector(".account-menu[open]");
  if (menu && !menu.contains(event.target)) menu.open = false;
});
document.addEventListener("keydown", (event) => {
  const menu = document.querySelector(".account-menu[open]");
  if (menu && event.key === "Escape") menu.open = false;
});

// The Back button can show a saved copy of a page, so reload it to check the session.
addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
