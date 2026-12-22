/* reaction-prosthesis ui. client-side only: catalog.json + your
   imported images (indexeddb) + corrections (localstorage).
   nothing leaves the device; nothing auto-sends. */
(function () {
  "use strict";
  var core = window.RP_CORE, render = window.RP_RENDER;
  var $ = function (s) { return document.querySelector(s); };
  var esc = render.esc;

  var seedCatalog = [];
  var imported = [];           // archetype-shaped, with imageHref
  var corrections = loadCorrections();
  var selectedIntent = "", selectedRegister = "";
  var chatAssigned = null;     // last storyboard state

  function catalog() { return seedCatalog.concat(imported); }

  /* ---------- persistence ---------- */
  function loadCorrections() {
    try {
      return JSON.parse(localStorage.getItem("rp-corrections") || "{}");
    } catch (e) { return {}; }
  }
  function saveCorrections() {
    try {
      localStorage.setItem("rp-corrections", JSON.stringify(corrections));
    } catch (e) { /* private mode: corrections just don't persist */ }
  }
  function correct(id, kind) {
    corrections[id] = corrections[id] || { up: 0, down: 0, notThis: 0 };
    corrections[id][kind] += 1;
    saveCorrections();
  }

  var dbPromise = null;
  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open("reaction-prosthesis", 1);
      req.onupgradeneeded = function () {
        req.result.createObjectStore("templates", { keyPath: "id" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }
  function idbAll() {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var req = d.transaction("templates").objectStore("templates")
          .getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return []; });
  }
  function idbPut(t) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction("templates", "readwrite");
        tx.objectStore("templates").put(t);
        tx.oncomplete = resolve; tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function idbDelete(id) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction("templates", "readwrite");
        tx.objectStore("templates").delete(id);
        tx.oncomplete = resolve; tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  /* ---------- png export ---------- */
  function svgToPngBlob(svg, size) {
    size = size || 1000;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(
        new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
      var img = new Image();
      img.onload = function () {
        var scale = size / (img.naturalWidth || 800);
        var canvas = document.createElement("canvas");
        canvas.width = Math.round((img.naturalWidth || 800) * scale);
        canvas.height = Math.round((img.naturalHeight || 800) * scale);
        canvas.getContext("2d").drawImage(img, 0, 0,
          canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (b) {
          b ? resolve(b) : reject(new Error("png encode failed"));
        }, "image/png");
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("svg rasterize failed"));
      };
      img.src = url;
    });
  }
  function download(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function copyPng(svg, statusEl) {
    svgToPngBlob(svg).then(function (blob) {
      if (navigator.clipboard && window.ClipboardItem) {
        return navigator.clipboard.write(
          [new ClipboardItem({ "image/png": blob })]).then(function () {
          statusEl.textContent = "copied. paste it where the moment is.";
        });
      }
      download(blob, "reaction.png");
      statusEl.textContent =
        "clipboard image write unavailable here — downloaded instead.";
    }).catch(function (e) {
      statusEl.textContent = "copy failed (" + e.message +
        ") — try download png.";
    });
  }

  /* ---------- shared card ---------- */
  function slotFieldsHtml(a, slotText) {
    return a.slots.map(function (s) {
      return '<div class="slotfield"><label for="">' + esc(s.label) +
        '</label><input type="text" data-slot="' + esc(s.role) +
        '" value="' + esc(slotText[s.role] || "") + '"></div>';
    }).join("");
  }
  function readSlots(cardEl, a) {
    var out = {};
    a.slots.forEach(function (s) {
      var input = cardEl.querySelector('[data-slot="' + s.role + '"]');
      out[s.role] = input ? input.value : "";
    });
    return out;
  }
  function whyHtml(why) {
    if (!why || !why.length) {
      return '<div class="why"><span>no strong signal — a guess</span></div>';
    }
    return '<div class="why">' + why.map(function (w) {
      return "<span>" + esc(w) + "</span>";
    }).join("") + "</div>";
  }

  /* ---------- live mode ---------- */
  function buildChips(el, values, get, set) {
    el.innerHTML = values.map(function (v) {
      return '<button type="button" class="chip" data-v="' + esc(v) +
        '" aria-pressed="false"><span class="mark" aria-hidden="true">' +
        '</span>' + esc(v) + "</button>";
    }).join("");
    el.addEventListener("click", function (e) {
      var btn = e.target.closest(".chip");
      if (!btn) return;
      set(get() === btn.dataset.v ? "" : btn.dataset.v);
      el.querySelectorAll(".chip").forEach(function (c) {
        var on = c.dataset.v === get();
        c.setAttribute("aria-pressed", on ? "true" : "false");
        c.querySelector(".mark").textContent = on ? "✓ " : "";
      });
    });
  }

  function runLive() {
    var context = $("#live-context").value.trim();
    var status = $("#live-status");
    if (!context && !selectedIntent) {
      status.textContent = "give me a moment, or at least an intent chip.";
      return;
    }
    var intensity = parseInt($("#live-intensity").value, 10) || 0;
    var ranked = core.rankCandidates(catalog(), {
      context: context, intent: selectedIntent || undefined,
      register: selectedRegister || undefined,
      target: $("#live-target").value || undefined,
      intensity: intensity || undefined
    }, corrections).slice(0, 3);
    status.textContent = "three gestures, reasons showing. " +
      "edit the words, then copy — nothing sends itself.";
    var wrap = $("#live-results");
    wrap.innerHTML = "";
    ranked.forEach(function (r) {
      var a = r.archetype;
      var slotText = core.fillSlots(a, context);
      var card = document.createElement("article");
      card.className = "card";
      card.innerHTML =
        "<h3>" + esc(a.name) + "</h3>" +
        '<p class="meta">' + esc(a.functions.join(" · ")) + " — " +
        esc(a.register) + ", aimed at " + esc(a.target) +
        ", intensity " + a.intensity + "/5 · score " +
        (Math.round(r.score * 10) / 10) + "</p>" +
        '<div class="preview">' + render.buildSvg(a, slotText) + "</div>" +
        whyHtml(r.why) + slotFieldsHtml(a, slotText) +
        '<div class="actions">' +
        '<button type="button" data-act="copy">copy png</button>' +
        '<button type="button" data-act="download">download png</button>' +
        "</div>" +
        '<div class="feedback">' +
        '<button type="button" data-act="up" aria-label="good match">👍 yes</button>' +
        '<button type="button" data-act="down" aria-label="bad match">👎 meh</button>' +
        '<button type="button" data-act="notThis">not this</button>' +
        "</div>";
      function refresh() {
        card.querySelector(".preview").innerHTML =
          render.buildSvg(a, readSlots(card, a));
      }
      card.addEventListener("input", refresh);
      card.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-act]");
        if (!btn) return;
        var act = btn.dataset.act;
        var svg = render.buildSvg(a, readSlots(card, a));
        if (act === "copy") copyPng(svg, status);
        else if (act === "download") {
          svgToPngBlob(svg).then(function (b) {
            download(b, a.id + ".png");
            status.textContent = "downloaded " + a.id + ".png";
          });
        } else if (act === "up" || act === "down" || act === "notThis") {
          correct(a.id, act);
          status.textContent = act === "up"
            ? "noted — " + a.name + " weighs more next time."
            : "noted — " + a.name + " weighs less next time." +
              (act === "notThis" ? " re-rolling…" : "");
          if (act === "notThis") runLive();
        }
      });
      wrap.appendChild(card);
    });
  }

  /* ---------- chat log mode ---------- */
  function runChat() {
    var text = $("#chat-input").value;
    var status = $("#chat-status");
    var turns = core.parseLog(text);
    if (!turns.length) {
      status.textContent = "paste a log first.";
      return;
    }
    var beats = core.groupBeats(turns);
    chatAssigned = core.assignBeats(beats, catalog(), corrections, {});
    chatAssigned.forEach(function (entry) { entry.pick = 0; });
    var silent = chatAssigned.filter(function (e) { return e.silent; }).length;
    status.textContent = beats.length + " beats, " +
      (beats.length - silent) + " with images, " + silent +
      " silent. swap any beat through its candidates; edits stick.";
    $("#chat-sheet").disabled = false;
    $("#chat-html").disabled = false;
    renderChat();
  }

  function renderChat() {
    var wrap = $("#chat-results");
    wrap.innerHTML = "";
    chatAssigned.forEach(function (entry, i) {
      var el = document.createElement("article");
      el.className = "beat" + (entry.silent ? " silent" : "");
      var head = '<p class="who">' + esc(entry.beat.speaker) + "</p>" +
        '<p class="said">' + esc(entry.beat.text) + "</p>";
      if (entry.silent) {
        el.innerHTML = head + '<p class="silence">— silence — ' +
          esc(entry.salience.reasons.join("; ") ||
            "low salience") + "</p>" +
          '<button type="button" data-act="force">give it an image anyway</button>';
        el.addEventListener("click", function (e) {
          if (!e.target.closest('[data-act="force"]')) return;
          var ranked = core.rankCandidates(catalog(),
            { context: entry.beat.text }, corrections).slice(0, 5);
          entry.silent = false;
          entry.candidates = ranked;
          entry.chosen = ranked[0];
          entry.pick = 0;
          entry.slotText = core.fillSlots(ranked[0].archetype,
            entry.beat.text);
          renderChat();
        });
        wrap.appendChild(el);
        return;
      }
      var cand = entry.candidates[entry.pick % entry.candidates.length];
      var a = cand.archetype;
      if (!entry.slotText || entry.slotFor !== a.id) {
        entry.slotText = core.fillSlots(a, entry.beat.text);
        entry.slotFor = a.id;
      }
      el.innerHTML = head +
        '<div class="preview">' +
        render.buildSvg(a, entry.slotText) + "</div>" +
        '<p class="meta">' + esc(a.name) + " · candidate " +
        ((entry.pick % entry.candidates.length) + 1) + " of " +
        entry.candidates.length + "</p>" + whyHtml(cand.why) +
        slotFieldsHtml(a, entry.slotText) +
        '<div class="row">' +
        '<button type="button" data-act="swap">swap to next candidate</button>' +
        '<button type="button" data-act="copy">copy png</button>' +
        '<button type="button" data-act="silence">make it silent</button>' +
        "</div>";
      el.addEventListener("input", function () {
        entry.slotText = readSlots(el, a);
        el.querySelector(".preview").innerHTML =
          render.buildSvg(a, entry.slotText);
      });
      el.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-act]");
        if (!btn) return;
        if (btn.dataset.act === "swap") {
          entry.pick += 1;
          entry.slotFor = null;
          renderChat();
        } else if (btn.dataset.act === "copy") {
          copyPng(render.buildSvg(a, entry.slotText), $("#chat-status"));
        } else if (btn.dataset.act === "silence") {
          entry.silent = true;
          entry.salience = { reasons: ["you chose silence"] };
          renderChat();
        }
      });
      wrap.appendChild(el);
    });
  }

  function chatSvgs() {
    return chatAssigned.filter(function (e) { return !e.silent; })
      .map(function (entry) {
        var cand = entry.candidates[entry.pick % entry.candidates.length];
        return { entry: entry, archetype: cand.archetype,
                 svg: render.buildSvg(cand.archetype, entry.slotText) };
      });
  }

  function exportContactSheet() {
    var items = chatSvgs();
    if (!items.length) return;
    var cols = Math.min(3, items.length);
    var cell = 520, labelH = 64;
    var rows = Math.ceil(items.length / cols);
    var canvas = document.createElement("canvas");
    canvas.width = cols * cell;
    canvas.height = rows * (cell + labelH);
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#101418";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#e8edf2";
    ctx.font = "600 26px system-ui, sans-serif";
    var pending = items.length;
    items.forEach(function (item, i) {
      var x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + labelH);
      var url = URL.createObjectURL(
        new Blob([item.svg], { type: "image/svg+xml;charset=utf-8" }));
      var img = new Image();
      img.onload = function () {
        ctx.drawImage(img, x + 10, y + 10, cell - 20, cell - 20);
        URL.revokeObjectURL(url);
        var label = item.entry.beat.speaker + ": " +
          item.entry.beat.text.slice(0, 44);
        ctx.fillText(label, x + 14, y + cell + 40, cell - 28);
        if (--pending === 0) {
          canvas.toBlob(function (b) {
            download(b, "reaction-storyboard.png");
            $("#chat-status").textContent = "contact sheet downloaded.";
          }, "image/png");
        }
      };
      img.src = url;
    });
  }

  function exportStoryboardHtml() {
    var stamp = new Date().toISOString();
    var body = chatAssigned.map(function (entry) {
      var head = "<h2>" + esc(entry.beat.speaker) + "</h2><p>" +
        esc(entry.beat.text) + "</p>";
      if (entry.silent) return "<section>" + head +
        "<p><em>— silence —</em></p></section>";
      var cand = entry.candidates[entry.pick % entry.candidates.length];
      return "<section>" + head +
        render.buildSvg(cand.archetype, entry.slotText) +
        "<p>" + esc(cand.archetype.name) + " · " +
        esc(cand.why.join("; ")) + "</p></section>";
    }).join("\n");
    var html = "<!doctype html><html lang=\"en\"><head><meta charset=" +
      "\"utf-8\"><meta name=\"viewport\" content=\"width=device-width," +
      "initial-scale=1\"><title>reaction storyboard</title><style>" +
      "body{font-family:system-ui,sans-serif;background:#101418;" +
      "color:#e8edf2;max-width:640px;margin:0 auto;padding:20px}" +
      "svg{width:100%;height:auto;border-radius:12px}" +
      "section{margin:28px 0}</style></head><body>" +
      "<h1>reaction storyboard</h1><p>generated " + stamp +
      " by reaction-prosthesis</p>" + body + "</body></html>";
    download(new Blob([html], { type: "text/html" }),
      "reaction-storyboard.html");
    $("#chat-status").textContent = "storyboard html downloaded.";
  }

  /* ---------- import mode ---------- */
  function fileToTemplate(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var name = file.name.replace(/\.[^.]+$/, "")
            .replace(/[-_]+/g, " ").toLowerCase();
          resolve({
            id: "imported-" + Date.now().toString(36) + "-" +
              Math.random().toString(36).slice(2, 7),
            name: name || "imported template",
            functions: ["mock"], register: "deadpan",
            target: "situation", intensity: 3,
            keywords: name.split(/\s+/).filter(Boolean),
            w: 800, h: 800, panels: [],
            imageHref: reader.result,
            slotPreset: "bottom",
            slots: render.presetSlots("bottom", 800, 800),
            imported: true
          });
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function optionsHtml(values, current) {
    return values.map(function (v) {
      return '<option value="' + esc(v) + '"' +
        (v === current ? " selected" : "") + ">" + esc(v) + "</option>";
    }).join("");
  }

  function renderImported() {
    var wrap = $("#import-list");
    wrap.innerHTML = "";
    if (!imported.length) {
      wrap.innerHTML = '<p class="note">no imported templates yet — ' +
        "the abstract seed catalog (" + seedCatalog.length +
        " archetypes) is carrying the load.</p>";
      return;
    }
    imported.forEach(function (t) {
      var card = document.createElement("article");
      card.className = "card";
      card.innerHTML =
        '<div class="preview">' +
        render.buildSvg(t, core.fillSlots(t, t.name)) + "</div>" +
        '<div class="taggrid">' +
        '<label>name<input type="text" data-f="name" value="' +
        esc(t.name) + '"></label>' +
        '<label>function<select data-f="function">' +
        optionsHtml(core.FUNCTIONS, t.functions[0]) + "</select></label>" +
        '<label>register<select data-f="register">' +
        optionsHtml(core.REGISTERS, t.register) + "</select></label>" +
        '<label>target<select data-f="target">' +
        optionsHtml(core.TARGETS, t.target) + "</select></label>" +
        '<label>slot preset<select data-f="slotPreset">' +
        optionsHtml(["top", "bottom", "two-panel", "free"],
          t.slotPreset || "bottom") + "</select></label>" +
        '<label>keywords (comma separated)<input type="text" ' +
        'data-f="keywords" value="' + esc(t.keywords.join(", ")) +
        '"></label></div>' +
        '<div class="actions">' +
        '<button type="button" data-act="save">save tags</button>' +
        '<button type="button" data-act="delete">remove</button></div>';
      card.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-act]");
        if (!btn) return;
        if (btn.dataset.act === "delete") {
          imported = imported.filter(function (x) { return x.id !== t.id; });
          idbDelete(t.id).then(renderImported);
          $("#import-status").textContent = "removed " + t.name + ".";
        } else if (btn.dataset.act === "save") {
          var get = function (f) {
            return card.querySelector('[data-f="' + f + '"]').value;
          };
          t.name = get("name").trim() || t.name;
          t.functions = [get("function")];
          t.register = get("register");
          t.target = get("target");
          t.slotPreset = get("slotPreset");
          t.slots = render.presetSlots(t.slotPreset, t.w, t.h);
          t.keywords = get("keywords").split(",")
            .map(function (s) { return s.trim().toLowerCase(); })
            .filter(Boolean);
          idbPut(t).then(renderImported);
          $("#import-status").textContent =
            "saved. " + t.name + " is in the scoring pool.";
        }
      });
      wrap.appendChild(card);
    });
  }

  function importFiles(files) {
    var images = Array.prototype.filter.call(files, function (f) {
      return f.type.indexOf("image/") === 0;
    });
    if (!images.length) {
      $("#import-status").textContent = "no image files in that drop.";
      return;
    }
    Promise.all(images.map(fileToTemplate)).then(function (templates) {
      return Promise.all(templates.map(idbPut)).then(function () {
        imported = imported.concat(templates);
        renderImported();
        $("#import-status").textContent = templates.length +
          " template(s) imported and stored on this device. " +
          "tag them below so the scorer can find them.";
      });
    }).catch(function (e) {
      $("#import-status").textContent = "import failed: " + e.message;
    });
  }

  function exportCatalog() {
    var payload = {
      kind: "reaction-prosthesis-catalog-export", version: 1,
      exportedAt: new Date().toISOString(),
      corrections: corrections, imported: imported
    };
    download(new Blob([JSON.stringify(payload, null, 1)],
      { type: "application/json" }), "reaction-prosthesis-catalog.json");
    $("#import-status").textContent =
      "catalog exported (imported templates + corrections).";
  }

  function importCatalog(file) {
    file.text().then(function (text) {
      var payload = JSON.parse(text);
      var incoming = payload.imported || payload.archetypes || [];
      var byId = {};
      imported.forEach(function (t) { byId[t.id] = t; });
      incoming.forEach(function (t) {
        if (t && t.id && t.imageHref) byId[t.id] = t;
      });
      imported = Object.keys(byId).map(function (k) { return byId[k]; });
      if (payload.corrections) {
        corrections = Object.assign({}, corrections, payload.corrections);
        saveCorrections();
      }
      return Promise.all(imported.map(idbPut));
    }).then(function () {
      renderImported();
      $("#import-status").textContent =
        "catalog imported and merged by id.";
    }).catch(function (e) {
      $("#import-status").textContent = "catalog import failed: " +
        e.message;
    });
  }

  /* ---------- wiring ---------- */
  function switchMode(mode) {
    document.querySelectorAll(".tabs [data-mode]").forEach(function (b) {
      b.setAttribute("aria-selected",
        b.dataset.mode === mode ? "true" : "false");
    });
    ["live", "chat", "import"].forEach(function (m) {
      $("#mode-" + m).hidden = m !== mode;
    });
  }

  function init() {
    document.querySelectorAll(".tabs [data-mode]").forEach(function (b) {
      b.addEventListener("click", function () {
        switchMode(b.dataset.mode);
      });
    });
    buildChips($("#intent-chips"), core.FUNCTIONS,
      function () { return selectedIntent; },
      function (v) { selectedIntent = v; });
    buildChips($("#register-chips"), core.REGISTERS,
      function () { return selectedRegister; },
      function (v) { selectedRegister = v; });
    $("#live-go").addEventListener("click", runLive);
    $("#live-context").addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") runLive();
    });
    $("#live-intensity").addEventListener("input", function (e) {
      $("#intensity-out").textContent =
        e.target.value === "0" ? "any" : e.target.value + "/5";
    });
    $("#reset-corrections").addEventListener("click", function () {
      corrections = {};
      saveCorrections();
      $("#live-status").textContent = "corrections forgotten.";
    });
    $("#chat-go").addEventListener("click", runChat);
    $("#chat-sheet").addEventListener("click", exportContactSheet);
    $("#chat-html").addEventListener("click", exportStoryboardHtml);

    var dz = $("#dropzone"), picker = $("#file-pick");
    dz.addEventListener("click", function () { picker.click(); });
    dz.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") picker.click();
    });
    picker.addEventListener("change", function () {
      importFiles(picker.files); picker.value = "";
    });
    ["dragenter", "dragover"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) {
        e.preventDefault(); dz.classList.add("drag");
      });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) {
        e.preventDefault(); dz.classList.remove("drag");
      });
    });
    dz.addEventListener("drop", function (e) {
      importFiles(e.dataTransfer.files);
    });
    $("#catalog-export").addEventListener("click", exportCatalog);
    $("#catalog-import").addEventListener("change", function (e) {
      if (e.target.files[0]) importCatalog(e.target.files[0]);
      e.target.value = "";
    });

    var catalogReady = window.RP_CATALOG
      ? Promise.resolve(window.RP_CATALOG)
      : fetch("/catalog.json").then(function (r) { return r.json(); })
          .catch(function () { return fetch("catalog.json")
            .then(function (r) { return r.json(); }); });
    catalogReady.then(function (data) {
      seedCatalog = data.archetypes || data;
      return idbAll();
    }).then(function (stored) {
      imported = stored;
      renderImported();
      $("#live-status").textContent = seedCatalog.length +
        " seed archetypes loaded" +
        (imported.length ? " + " + imported.length + " imported." : ".");
    }).catch(function (e) {
      $("#live-status").textContent = "catalog failed to load: " +
        e.message;
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else { init(); }
})();
