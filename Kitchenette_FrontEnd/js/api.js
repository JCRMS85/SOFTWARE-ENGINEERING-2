(() => {
  // Keep the PHP folder path here so every page uses the same location.
  const backendPath = "../../Kitchenette_BackEnd/auth/";

  // Resolve the path from this script so root and nested pages reach the same PHP folder.
  const backendUrl = new URL(backendPath, document.currentScript.src);
  let csrfToken = "";

  // Read JSON replies and reject HTML error pages or broken server responses.
  async function readJson(response) {
    let result;

    try {
      result = await response.json();
    } catch {
      throw new Error("The server returned an invalid response. Check the PHP endpoint.");
    }

    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new Error("The server returned an invalid response. Check the PHP endpoint.");
    }

    return result;
  }

  // Keep network failures understandable on every authentication page.
  async function sendRequest(url, options) {
    try {
      return await fetch(url, options);
    } catch {
      throw new Error("Could not reach the server. Check your connection and try again.");
    }
  }

  // Use GET only for public configuration and the current server session status.
  async function get(file) {
    const response = await sendRequest(new URL(file, backendUrl), {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const result = await readJson(response);

    // PHP may leave out "success", so only an explicit false is a failure.
    if (!response.ok || result.success === false) {
      throw new Error(result.message || "The request could not be completed.");
    }

    return result;
  }

  // Request a CSRF token before sending any form data that changes the server.
  async function getCsrfToken() {
    if (csrfToken) return csrfToken;

    const result = await get("csrf_token.php");

    if (!result.csrfToken) {
      throw new Error("The security token could not be loaded. Refresh the page.");
    }

    csrfToken = result.csrfToken;
    return csrfToken;
  }

  // Send every authentication form to its real PHP endpoint.
  async function post(file, data) {
    // Your PHP has no csrf_token.php yet, so send without a token if it is missing.
    const token = await getCsrfToken().catch(() => "");
    const response = await sendRequest(new URL(file, backendUrl), {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...data, csrfToken: token }),
    });
    const result = await readJson(response);

    // Accept a new token if PHP rotates it after an authentication change.
    if (result.csrfToken) csrfToken = result.csrfToken;

    return {
      // The HTTP status says if the request worked.
      ok: response.ok && result.success !== false,
      result,
    };
  }

  // Share the small request helper with the auth pages and the common header.
  window.KitchenetteAuth = { get, post };
})();
