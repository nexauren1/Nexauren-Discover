import { listings } from "./data.js";
import { showToast } from "./app.js";

const grid = document.querySelector("#resultsGrid");
if (grid) {
  const queryInput = document.querySelector("#exploreQuery");
  const searchForm = document.querySelector("#exploreSearch");
  const sortSelect = document.querySelector("#exploreSort");
  const chips = [...document.querySelectorAll("[data-category]")];
  const count = document.querySelector("#resultCount");
  const title = document.querySelector("#resultsTitle");
  const empty = document.querySelector("#noResults");
  const clearButton = document.querySelector("#clearFilters");
  const params = new URLSearchParams(window.location.search);

  let selectedCategory = params.get("category") || "All";
  let currentQuery = params.get("q") || "";
  let currentSort = params.get("sort") || "recommended";
  queryInput.value = currentQuery;
  if (["recommended", "newest", "trending", "name"].includes(currentSort)) sortSelect.value = currentSort;

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
  }

  function cardMarkup(item) {
    const tags = item.tags.map((tag) => "<span>" + escapeHTML(tag) + "</span>").join("");
    return '<article class="listing-card explore-card">' +
      '<a class="listing-visual ' + escapeHTML(item.visual) + '" href="/explore/?q=' + encodeURIComponent(item.name) + '" aria-label="Find ' + escapeHTML(item.name) + '">' +
        '<span class="visual-chip">' + escapeHTML(item.category.toUpperCase()) + '</span>' +
        '<span class="visual-symbol">' + escapeHTML(item.mark) + '</span>' +
      '</a>' +
      '<div class="listing-body">' +
        '<div class="listing-topline"><span class="listing-category">' + escapeHTML(item.type) + '</span>' +
        '<button class="save-button" type="button" data-save-id="' + escapeHTML(item.id) + '" aria-label="Save ' + escapeHTML(item.name) + '" aria-pressed="false">♡</button></div>' +
        '<h3>' + escapeHTML(item.name) + '</h3><p>' + escapeHTML(item.description) + '</p>' +
        '<div class="listing-tags">' + tags + '</div>' +
        '<div class="listing-foot"><span>' + escapeHTML(item.category) + '</span><span class="listing-arrow">↗</span></div>' +
      '</div></article>';
  }

  function render() {
    const normalizedQuery = currentQuery.trim().toLowerCase();
    let results = listings.filter((item) => {
      const matchesCategory = selectedCategory === "All" || item.category === selectedCategory;
      const haystack = [item.name, item.category, item.description, item.type, ...item.tags].join(" ").toLowerCase();
      return matchesCategory && (!normalizedQuery || haystack.includes(normalizedQuery));
    });

    if (currentSort === "newest") results.sort((a, b) => b.sortDate.localeCompare(a.sortDate));
    if (currentSort === "trending") results.sort((a, b) => b.trend - a.trend);
    if (currentSort === "name") results.sort((a, b) => a.name.localeCompare(b.name));

    grid.innerHTML = results.map(cardMarkup).join("");
    count.textContent = results.length + (results.length === 1 ? " find" : " finds");
    title.textContent = selectedCategory === "All" ? "All discoveries" : selectedCategory;
    empty.hidden = results.length !== 0;
    grid.hidden = results.length === 0;
    chips.forEach((chip) => chip.classList.toggle("active", chip.dataset.category === selectedCategory));
    document.querySelectorAll("[data-save-id]").forEach((button) => {
      let saved = [];
      try { saved = JSON.parse(localStorage.getItem("nexauren-discover-preview-saved") || "[]"); } catch {}
      const active = Array.isArray(saved) && saved.includes(button.dataset.saveId);
      button.setAttribute("aria-pressed", String(active));
      button.textContent = active ? "♥" : "♡";
    });
  }

  chips.forEach((chip) => chip.addEventListener("click", () => {
    selectedCategory = chip.dataset.category;
    render();
  }));

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    currentQuery = queryInput.value;
    render();
    const url = new URL(window.location.href);
    if (currentQuery.trim()) url.searchParams.set("q", currentQuery.trim());
    else url.searchParams.delete("q");
    history.replaceState({}, "", url);
  });

  sortSelect.addEventListener("change", () => {
    currentSort = sortSelect.value;
    render();
  });

  clearButton.addEventListener("click", () => {
    selectedCategory = "All";
    currentQuery = "";
    queryInput.value = "";
    currentSort = "recommended";
    sortSelect.value = currentSort;
    history.replaceState({}, "", "/explore/");
    render();
    showToast("Filters cleared.");
  });

  render();
}