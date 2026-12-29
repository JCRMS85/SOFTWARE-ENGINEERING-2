// Loads the shared header and footer, and fixes their paths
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
  });
  box.replaceWith(part.content);
});
