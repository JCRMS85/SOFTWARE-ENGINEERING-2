// Show the existing Terms and Privacy placeholder text without leaving registration.
const policyPopup = document.querySelector("#policy-popup");
const policyTitle = document.querySelector("#policy-popup-title");
const policyText = document.querySelector("#policy-popup-text");
const closePolicyPopup = policyPopup.querySelector("[data-popup-close]");

// Keep the same placeholder text used by the separate policy pages.
const policyContent = {
  terms: {
    title: "Terms of Service",
    text: "This page is coming soon.",
  },
  privacy: {
    title: "Privacy Policy",
    text: "This page is coming soon.",
  },
};

// Open the selected policy in a dialog on the registration page.
document.querySelectorAll("[data-policy-popup]").forEach((link) => {
  link.addEventListener("click", (event) => {
    // Prevent navigation and prevent the label from toggling the agreement checkbox.
    event.preventDefault();
    event.stopPropagation();

    // Show the matching title and keep the approved placeholder wording.
    const policy = policyContent[link.dataset.policyPopup];
    if (!policy) return;

    policyTitle.textContent = policy.title;
    policyText.textContent = policy.text;
    policyPopup.showModal();
  });
});

// Close the dialog without resetting or submitting the registration form.
closePolicyPopup.addEventListener("click", () => {
  policyPopup.close();
});

// The browser's native dialog behavior closes the pop-up when Escape is pressed.
