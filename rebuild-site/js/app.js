const toastRegion = document.querySelector(".toast-region");

export function showToast(message) {
  if (!toastRegion) return;
  const toast = document.createElement("div");
  toast.className = "toast-message";
  toast.textContent = message;
  toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 2800);
}

const menuToggle = document.querySelector("[data-menu-toggle]");
const mobileNav = document.querySelector("[data-mobile-nav]");

if (menuToggle && mobileNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    mobileNav.hidden = isOpen;
    menuToggle.setAttribute("aria-label", isOpen ? "Open menu" : "Close menu");
  });

  mobileNav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      mobileNav.hidden = true;
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open menu");
    }
  });
}

const savedKey = "nexauren-discover-preview-saved";
function readSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(savedKey) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function updateSaveButtons() {
  const saved = readSaved();
  document.querySelectorAll("[data-save-id]").forEach((button) => {
    const active = saved.includes(button.dataset.saveId);
    button.setAttribute("aria-pressed", String(active));
    button.textContent = active ? "♥" : "♡";
  });
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-save-id]");
  if (!button) return;

  const saved = readSaved();
  const id = button.dataset.saveId;
  const exists = saved.includes(id);
  const next = exists ? saved.filter((item) => item !== id) : [...saved, id];

  try {
    localStorage.setItem(savedKey, JSON.stringify(next));
    updateSaveButtons();
    showToast(exists ? "Removed from your saved finds." : "Saved for later.");
  } catch {
    showToast("Your browser could not save this item.");
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    window.location.href = "/explore/";
  }
});

updateSaveButtons();