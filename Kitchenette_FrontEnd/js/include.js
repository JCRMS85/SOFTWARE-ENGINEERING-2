// ----- Customer session (front-end part; PHP must also expire the real one) -----
const IDLE_LIMIT = 30 * 60 * 1000; // 30 minutes
const signedIn = () => localStorage.getItem("lastActive") !== null;
const rootPath = document.querySelector("[data-include]")?.dataset.base || "";

function logout(timedOut) {
  localStorage.removeItem("lastActive");
  const note = timedOut ? "#timeout" : ""; // login page explains it
  location.assign(rootPath + "auth/login_customer.html" + note);
}

// ends an idle session, otherwise restarts the 30 minutes when the person does something
function checkIdle(isActivity) {
  if (!signedIn()) return;
  if (Date.now() - localStorage.getItem("lastActive") >= IDLE_LIMIT)
    return logout(true);
  if (isActivity) localStorage.setItem("lastActive", Date.now());
}
["click", "keydown", "mousemove", "scroll", "touchstart"].forEach((type) =>
  addEventListener(type, () => checkIdle(true), { passive: true }),
);
setInterval(checkIdle, 10000); // look every 10 seconds
checkIdle(true); // opening a page counts as activity

// the header's Login button becomes Logout
function showLogout(header, base) {
  const link = header.querySelector(".login-btn");
  link.textContent = "Logout";
  link.addEventListener("click", (event) => {
    event.preventDefault();
    logout(false);
  });
  document.querySelectorAll("[data-guest]").forEach((el) => (el.hidden = true)); // guest-only items
}

// ----- Shared header and footer -----
document.querySelectorAll("[data-include]").forEach(async (box) => {
  const base = box.dataset.base || "";
  const res = await fetch(`${base}includes/${box.dataset.include}.html`);
  if (!res.ok) return;
  const part = document.createElement("template");
  part.innerHTML = await res.text();
  part.content.querySelectorAll("a[href], img[src]").forEach((el) => {
    const attr = el.tagName === "A" ? "href" : "src";
    const path = el.getAttribute(attr);
    if (!/^(#|http|mailto|tel)/.test(path)) el.setAttribute(attr, base + path);
    // mark the link of the current page, so the header can underline/highlight it
    const here = location.pathname.replace(/\/$/, "/index.html");
    if (
      el.tagName === "A" &&
      new URL(el.getAttribute("href"), location.href).pathname === here
    )
      el.setAttribute("aria-current", "page");
  });
  if (box.dataset.include === "header" && signedIn())
    showLogout(part.content, base);
  box.replaceWith(part.content);
});

// ----- Side drawer menu (phones and tablets) -----
// Listen on document because the shared header loads asynchronously.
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
    if (document.querySelector(".site-header nav.open")) {
      setNavOpen(false);
    }
  }
});

document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    document.querySelector(".site-header nav.open")
  ) {
    setNavOpen(false, true);
  }
});

matchMedia("(min-width: 1024px)").addEventListener("change", (event) => {
  if (event.matches) setNavOpen(false);
});
