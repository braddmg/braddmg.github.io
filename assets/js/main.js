(function () {
  var root = document.documentElement;
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // ---- Cambio de idioma ES / EN ----
  document.querySelectorAll("[data-lang-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-lang") === "es" ? "en" : "es";
      root.setAttribute("data-lang", next);
      root.setAttribute("lang", next);
      store("lang", next);
      updateCopyLabels();
    });
  });

  // ---- Modo claro / oscuro ----
  document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      store("theme", next);
    });
  });

  // ---- Botón para copiar cada bloque de código ----
  var labels = { es: ["Copiar", "¡Copiado!"], en: ["Copy", "Copied!"] };
  function lang() { return root.getAttribute("data-lang") === "en" ? "en" : "es"; }
  function updateCopyLabels() {
    document.querySelectorAll(".copy-btn:not(.done)").forEach(function (b) { b.textContent = labels[lang()][0]; });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  document.querySelectorAll(".content pre").forEach(function (pre) {
    // Rouge envuelve el <pre> en div.highlighter-rouge > div.highlight
    var host = pre.closest(".highlighter-rouge") || pre.closest("figure.highlight") || pre;
    if (host.parentNode && host.parentNode.classList && host.parentNode.classList.contains("code-block")) return;
    var wrap = document.createElement("div");
    wrap.className = "code-block";
    host.parentNode.insertBefore(wrap, host);
    wrap.appendChild(host);

    var m = (host.className || "").match(/language-(\w+)/);
    if (m && ["plaintext", "text", "yml", "yaml"].indexOf(m[1]) === -1) {
      var tag = document.createElement("span");
      tag.className = "code-lang"; tag.textContent = m[1];
      wrap.appendChild(tag);
    }

    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "copy-btn"; btn.textContent = labels[lang()][0];
    btn.setAttribute("aria-label", "Copiar código / Copy code");
    btn.addEventListener("click", function () {
      var code = pre.querySelector("code") || pre;
      copyText(code.innerText.replace(/\n$/, "")).then(function () {
        btn.textContent = labels[lang()][1]; btn.classList.add("done");
        setTimeout(function () { btn.classList.remove("done"); btn.textContent = labels[lang()][0]; }, 1600);
      });
    });
    wrap.appendChild(btn);
  });

  // ---- Filtro por etiquetas en la lista de tutoriales ----
  var filters = document.querySelector(".filters");
  if (filters) {
    filters.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      filters.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
      var tag = b.getAttribute("data-tag");
      document.querySelectorAll(".post-item").forEach(function (li) {
        var tags = (li.getAttribute("data-tags") || "").split(" ");
        li.style.display = !tag || tags.indexOf(tag) > -1 ? "" : "none";
      });
    });
  }
})();
