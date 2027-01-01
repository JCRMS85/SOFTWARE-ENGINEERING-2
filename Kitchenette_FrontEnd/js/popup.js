// PLACEHOLDER pop-ups for Terms of Service and Privacy Policy.
// Replace the text below when the final versions are approved.
const POPUP_TEXT = {
  "terms.html": [
    "Terms of Service",
    "This is a placeholder. The final Terms of Service are not yet available.",
  ],
  "privacy.html": [
    "Privacy Policy",
    "This is a placeholder. The final Privacy Policy is not yet available.",
  ],
};

const infoPopup = document.createElement("dialog");
infoPopup.className = "info-popup";
infoPopup.innerHTML = `
  <h2 id="info-title"></h2>
  <p></p>
  <button type="button" class="submit-btn">Close</button>`;
infoPopup.setAttribute("aria-labelledby", "info-title");
document.body.append(infoPopup);
infoPopup.querySelector("button").addEventListener("click", () => infoPopup.close());

for (const [page, [title, text]] of Object.entries(POPUP_TEXT)) {
  document.querySelectorAll(`a[href$="${page}"]`).forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault(); // stay on the form, keep what was typed
      infoPopup.querySelector("h2").textContent = title;
      infoPopup.querySelector("p").textContent = text;
      infoPopup.showModal();
    });
  });
}
