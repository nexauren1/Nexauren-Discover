import { showToast } from "./app.js";

const dialog = document.querySelector("#campaignDialog");
const openButtons = document.querySelectorAll("[data-open-campaign]");
const budget = document.querySelector("#campaignBudget");
const budgetValue = document.querySelector("#budgetValue");
const duration = document.querySelector("#campaignDuration");
const dailyBudget = document.querySelector("#dailyBudget");

function updateBudget() {
  if (!budget || !duration || !budgetValue || !dailyBudget) return;
  const amount = Number(budget.value);
  const days = Number(duration.value);
  budgetValue.textContent = "$" + amount;
  dailyBudget.textContent = "$" + (amount / days).toFixed(2);
}

openButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (dialog && typeof dialog.showModal === "function") dialog.showModal();
  });
});

if (budget) budget.addEventListener("input", updateBudget);
if (duration) duration.addEventListener("change", updateBudget);
updateBudget();

document.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-studio-tab]");
  if (tab) {
    document.querySelectorAll("[data-studio-tab]").forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");
    const breadcrumb = document.querySelector(".breadcrumb strong");
    if (breadcrumb) breadcrumb.textContent = tab.textContent.trim();
    const target = document.getElementById(tab.dataset.studioTab);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    else showToast(tab.textContent.trim() + " is mapped in the rebuild plan and will be connected in a later phase.");
  }

  const dismiss = event.target.closest("[data-dismiss-warning]");
  if (dismiss) dismiss.closest(".preview-warning").remove();

  const action = event.target.closest("[data-demo-action]");
  if (!action) return;
  const messages = {
    listing: "Listing creation will be connected in the publishing phase.",
    campaign: "Preview settings only — no campaign was created and no payment was taken.",
    period: "Date-range controls will be connected to live analytics.",
    activity: "The activity feed will be connected to account events.",
    preview: "Listing actions will be connected to your account in the next phase."
  };
  showToast(messages[action.dataset.demoAction] || "This action is part of the next implementation phase.");
});

if (dialog) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}