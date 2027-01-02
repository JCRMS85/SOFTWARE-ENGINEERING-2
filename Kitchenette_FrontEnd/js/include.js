// Ask PHP whether the current browser has a valid server session.
async function updateAccountLink(header, base) {
  const link = header.querySelector(".login-btn");
  const status = header.querySelector(".logout-status");

  try {
    // Use the server session, not browser storage, to decide whether to show Logout.
    const session = await KitchenetteAuth.get("session_status.php");
    if (session.authenticated !== true) return;

    // Replace Login with Logout after PHP confirms an active session.
    link.textContent = "Logout";
    link.href = "#logout";

    // Send logout to PHP from every page that uses the shared header.
    link.addEventListener("click", async (event) => {
      event.preventDefault();

      // Ignore another click while the server logout request is still running.
      if (link.getAttribute("aria-disabled") === "true") return;
      link.setAttribute("aria-disabled", "true");
      link.textContent = "Logging out...";
      status.textContent = "";

      try {
        // Ask PHP to destroy the session and record administrative logout when required.
        const { ok, result } = await KitchenetteAuth.post("logout.php", {
          action: "logout",
        });

        if (!ok) {
          throw new Error(result.message || "Logout could not be completed.");
        }

        // Remove any temporary verification or password-reset tokens from this tab.
        sessionStorage.removeItem("registrationFlowToken");
        sessionStorage.removeItem("registrationEmail");
        sessionStorage.removeItem("resetToken");
        sessionStorage.removeItem("resetEmail");

        // Return to customer login only after PHP confirms logout.
        location.assign(base + "auth/login_customer.html");
      } catch (error) {
        // Keep the page open and allow retry if PHP is unavailable.
        link.removeAttribute("aria-disabled");
        link.textContent = "Logout";
        status.textContent = error.message || "Could not reach the server. Try logging out again.";
      }
    });

    // Hide guest-only items when the server confirms an active customer session.
    document.querySelectorAll("[data-guest]").forEach((item) => {
      item.hidden = true;
    });
  } catch {
    // Keep the public Login link when the session service is not available.
  }
}

// Load the shared header and footer on this page.
document.querySelectorAll("[data-include]").forEach(async (box) => {
  const base = box.dataset.base || "";

  try {
    // Load the selected shared HTML file.
    const response = await fetch(`${base}includes/${box.dataset.include}.html`);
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
