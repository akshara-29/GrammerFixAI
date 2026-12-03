(() => {
  "use strict";

  const ACCOUNTS_KEY = "polish.accounts.v1";
  const SESSION_KEY = "polish.session.v1";
  const HISTORY_PREFIX = "polish.history.v1:";
  const HISTORY_LIMIT = 30;
  const CONTACT_EMAIL = "you@example.com";
  const encoder = new TextEncoder();
  let toastTimer;

  function readJson(key, fallback) {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getAccounts() {
    const accounts = readJson(ACCOUNTS_KEY, {});
    if (!accounts || Array.isArray(accounts) || typeof accounts !== "object") {
      throw new Error("Saved account data is invalid. Clear this site's browser storage to continue.");
    }
    return accounts;
  }

  function getCurrentUser() {
    const email = localStorage.getItem(SESSION_KEY);
    if (!email) return null;
    const user = getAccounts()[email];
    if (!user) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return user;
  }

  function historyKey(email) {
    return HISTORY_PREFIX + encodeURIComponent(email);
  }

  function getUserHistory(email) {
    const items = readJson(historyKey(email), []);
    if (!Array.isArray(items)) {
      throw new Error("Saved history is invalid. Clear this site's browser storage to continue.");
    }
    return items;
  }

  function getHistoryEntry(id) {
    const user = getCurrentUser();
    if (!user) return null;
    return getUserHistory(user.email).find((item) => item.id === id) || null;
  }

  function storeHistory(original, corrected, changes) {
    const user = getCurrentUser();
    if (!user) return false;
    const items = getUserHistory(user.email);
    items.unshift({
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      original,
      corrected,
      changes,
      createdAt: new Date().toISOString()
    });
    writeJson(historyKey(user.email), items.slice(0, HISTORY_LIMIT));
    return true;
  }

  function bytesToHex(bytes) {
    return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function hashPassword(password, saltHex) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("Password protection requires a current browser. Open the site through localhost or HTTPS.");
    }
    const salt = Uint8Array.from(saltHex.match(/.{2}/g), (byte) => parseInt(byte, 16));
    const key = await window.crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await window.crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
      key,
      256
    );
    return bytesToHex(bits);
  }

  function createSalt() {
    if (!window.crypto || !window.crypto.getRandomValues) {
      throw new Error("Secure random numbers are unavailable in this browser.");
    }
    return bytesToHex(window.crypto.getRandomValues(new Uint8Array(16)));
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3000);
  }

  function setFormError(id, message) {
    const error = document.getElementById(id);
    if (!error) {
      showToast(message);
      return;
    }
    error.textContent = message;
    error.hidden = false;
  }

  function clearFormError(id) {
    const error = document.getElementById(id);
    if (error) {
      error.textContent = "";
      error.hidden = true;
    }
  }

  function updateNavigation() {
    const guestActions = document.getElementById("guest-actions");
    const userActions = document.getElementById("user-actions");
    if (!guestActions || !userActions) return;

    try {
      const user = getCurrentUser();
      guestActions.hidden = Boolean(user);
      userActions.hidden = !user;
      const greeting = document.getElementById("user-greeting");
      if (greeting && user) greeting.textContent = `Hi, ${user.name}`;
    } catch (error) {
      guestActions.hidden = false;
      userActions.hidden = true;
      showToast(error.message);
    }
  }

  function renderHistory() {
    const list = document.getElementById("history-list");
    if (!list) return;
    const intro = document.getElementById("history-intro");
    const clearButton = document.getElementById("clear-history");
    const signIn = document.getElementById("history-sign-in");

    let user;
    let items;
    try {
      user = getCurrentUser();
      items = user ? getUserHistory(user.email) : [];
    } catch (error) {
      list.replaceChildren();
      const errorBox = document.createElement("p");
      errorBox.className = "history-empty";
      errorBox.textContent = error.message;
      list.append(errorBox);
      showToast(error.message);
      return;
    }

    if (!user) {
      intro.textContent = "Log in to see the checks saved for this browser.";
      signIn.hidden = false;
      clearButton.hidden = true;
      const empty = document.createElement("p");
      empty.className = "history-empty";
      empty.textContent = "Your writing history is private to your local account on this device.";
      list.replaceChildren(empty);
      return;
    }

    intro.textContent = `Welcome back, ${user.name}. Your latest ${HISTORY_LIMIT} checks are listed here.`;
    signIn.hidden = true;
    clearButton.hidden = items.length === 0;
    list.replaceChildren();
    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "history-empty";
      empty.textContent = "No checks yet. Your next polished draft will show up here.";
      list.append(empty);
      return;
    }

    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "history-entry";
      const open = document.createElement("a");
      open.className = "history-open";
      open.href = `index.html?history=${encodeURIComponent(item.id)}#checker`;
      const title = document.createElement("strong");
      title.textContent = typeof item.corrected === "string" ? item.corrected.slice(0, 100) || "Empty check" : "Saved writing check";
      const detail = document.createElement("span");
      const date = new Date(item.createdAt);
      const dateText = Number.isNaN(date.getTime()) ? "Saved check" : date.toLocaleString();
      const fixCount = Array.isArray(item.changes) ? item.changes.length : 0;
      detail.textContent = `${dateText} · ${fixCount} ${fixCount === 1 ? "fix" : "fixes"}`;
      open.append(title, detail);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "history-delete";
      remove.textContent = "Delete";
      remove.setAttribute("aria-label", "Delete saved check");
      remove.addEventListener("click", () => deleteHistoryEntry(item.id));
      row.append(open, remove);
      list.append(row);
    });
  }

  function renderDashboard() {
    const summary = document.getElementById("dashboard-summary");
    if (!summary) return;
    const authRequired = document.getElementById("dashboard-auth-required");
    const intro = document.getElementById("dashboard-intro");
    const recent = document.getElementById("dashboard-recent");

    try {
      const user = getCurrentUser();
      if (!user) {
        summary.hidden = true;
        authRequired.hidden = false;
        intro.textContent = "Log in to see your personal writing activity.";
        return;
      }

      const items = getUserHistory(user.email);
      summary.hidden = false;
      authRequired.hidden = true;
      intro.textContent = "A quick look at your recent writing activity.";
      document.getElementById("dashboard-user-name").textContent = user.name;
      document.getElementById("dashboard-check-total").textContent = String(items.length);
      const fixes = items.reduce((total, item) => total + (Array.isArray(item.changes) ? item.changes.length : 0), 0);
      document.getElementById("dashboard-fix-total").textContent = String(fixes);
      const lastCheck = items.length ? new Date(items[0].createdAt) : null;
      document.getElementById("dashboard-last-check").textContent = lastCheck && !Number.isNaN(lastCheck.getTime())
        ? lastCheck.toLocaleDateString()
        : "—";
      recent.replaceChildren();
      if (items.length === 0) {
        const empty = document.createElement("p");
        empty.className = "history-empty";
        empty.textContent = "No saved checks yet. Start with a new draft.";
        recent.append(empty);
        return;
      }
      items.slice(0, 5).forEach((item) => {
        const row = document.createElement("div");
        row.className = "history-entry";
        const open = document.createElement("a");
        open.className = "history-open";
        open.href = `index.html?history=${encodeURIComponent(item.id)}#checker`;
        const title = document.createElement("strong");
        title.textContent = typeof item.corrected === "string" ? item.corrected.slice(0, 100) || "Empty check" : "Saved writing check";
        const detail = document.createElement("span");
        const date = new Date(item.createdAt);
        const dateText = Number.isNaN(date.getTime()) ? "Saved check" : date.toLocaleString();
        const fixCount = Array.isArray(item.changes) ? item.changes.length : 0;
        detail.textContent = `${dateText} · ${fixCount} ${fixCount === 1 ? "fix" : "fixes"}`;
        open.append(title, detail);
        row.append(open);
        recent.append(row);
      });
    } catch (error) {
      summary.hidden = true;
      authRequired.hidden = false;
      intro.textContent = error.message;
      showToast(error.message);
    }
  }

  function deleteHistoryEntry(id) {
    try {
      const user = getCurrentUser();
      if (!user) return;
      const items = getUserHistory(user.email).filter((item) => item.id !== id);
      writeJson(historyKey(user.email), items);
      renderHistory();
      showToast("Saved check deleted.");
    } catch (error) {
      showToast(error.message);
    }
  }

  function initializeLogin() {
    const form = document.getElementById("login-form");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFormError("login-error");
      const formData = new FormData(form);
      const email = String(formData.get("email")).trim().toLowerCase();
      const password = String(formData.get("password"));
      try {
        const account = getAccounts()[email];
        if (!account) {
          setFormError("login-error", "We couldn't find an account with that email and password.");
          return;
        }
        const passwordHash = await hashPassword(password, account.salt);
        if (passwordHash !== account.passwordHash) {
          setFormError("login-error", "We couldn't find an account with that email and password.");
          return;
        }
        localStorage.setItem(SESSION_KEY, email);
        window.location.href = "index.html";
      } catch (error) {
        setFormError("login-error", error.message);
      }
    });
  }

  function initializeRegistration() {
    const form = document.getElementById("register-form");
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearFormError("register-error");
      const formData = new FormData(form);
      const name = String(formData.get("name")).trim();
      const email = String(formData.get("email")).trim().toLowerCase();
      const password = String(formData.get("password"));
      if (password.length < 8) {
        setFormError("register-error", "Choose a password with at least 8 characters.");
        return;
      }
      try {
        const accounts = getAccounts();
        if (accounts[email]) {
          setFormError("register-error", "An account with this email already exists. Try logging in.");
          return;
        }
        const salt = createSalt();
        const passwordHash = await hashPassword(password, salt);
        accounts[email] = { name, email, salt, passwordHash };
        writeJson(ACCOUNTS_KEY, accounts);
        localStorage.setItem(SESSION_KEY, email);
        window.location.href = "index.html";
      } catch (error) {
        setFormError("register-error", error.message);
      }
    });
  }

  function initializeContact() {
    const form = document.getElementById("contact-form");
    if (!form) return;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      const name = String(formData.get("name")).trim();
      const email = String(formData.get("email")).trim();
      const message = String(formData.get("message")).trim();
      const subject = encodeURIComponent(`Polish website message from ${name}`);
      const body = encodeURIComponent(`${message}\n\nFrom: ${name}\nEmail: ${email}`);
      window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
      showToast(`Opening your email app. Update CONTACT_EMAIL in auth.js from ${CONTACT_EMAIL} to your inbox.`);
    });
  }

  function initializeLogout() {
    if (!document.getElementById("logout-message")) return;
    try {
      localStorage.removeItem(SESSION_KEY);
      updateNavigation();
    } catch (error) {
      document.getElementById("logout-message").textContent = `Could not clear the local session: ${error.message}`;
    }
  }

  function initializeClearHistory() {
    const button = document.getElementById("clear-history");
    if (!button) return;
    button.addEventListener("click", () => {
      try {
        const user = getCurrentUser();
        if (!user) return;
        if (!window.confirm("Delete all writing history for this browser account?")) return;
        writeJson(historyKey(user.email), []);
        renderHistory();
        showToast("Writing history cleared.");
      } catch (error) {
        showToast(error.message);
      }
    });
  }

  window.polishStoreHistory = storeHistory;
  window.polishGetHistoryEntry = getHistoryEntry;

  updateNavigation();
  initializeLogin();
  initializeRegistration();
  initializeContact();
  initializeLogout();
  initializeClearHistory();
  renderHistory();
  renderDashboard();
})();
