(function () {
  var key = "biaocai-lang";
  var button = document.getElementById("lang");

  function apply(lang) {
    var next = lang === "en" ? "en" : "zh";
    document.body.dataset.lang = next;
    document.documentElement.lang = next === "en" ? "en" : "zh-CN";
    if (button) {
      button.textContent = next === "en" ? "中文" : "English";
      button.setAttribute("aria-pressed", next === "en" ? "true" : "false");
    }
    try { localStorage.setItem(key, next); } catch (err) { /* private mode */ }
  }

  var saved = "zh";
  try { saved = localStorage.getItem(key) || "zh"; } catch (err) { saved = "zh"; }
  apply(saved);
  if (button) {
    button.addEventListener("click", function () {
      apply(document.body.dataset.lang === "en" ? "zh" : "en");
    });
  }

  var links = window.BIAOCAI || {};
  document.querySelectorAll("[data-link]").forEach(function (node) {
    var value = links[node.getAttribute("data-link")];
    if (value) node.setAttribute("href", value);
  });
})();
