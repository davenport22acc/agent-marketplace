const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function showError(message) {
  $("error").hidden = !message;
  $("error").textContent = message || "";
}

function showPrompt(prompt) {
  $("prompt-panel").hidden = false;
  $("prompt").textContent = prompt;
}

async function issuePrompt(agent) {
  const result = await api("/api/connect-prompt", {
    method: "POST",
    body: JSON.stringify({ agent }),
  });
  showPrompt(result.prompt);
}

$("register-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api("/api/register", {
      method: "POST",
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        password: form.get("password"),
        verified: form.get("verified") === "on",
      }),
    });
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    await issuePrompt(form.get("agent"));
    showError("");
  } catch (error) {
    showError(error.message);
  }
});

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    await issuePrompt(form.get("agent"));
    showError("");
  } catch (error) {
    showError(error.message);
  }
});

$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("prompt").textContent);
  $("copy").textContent = "Copied";
});
