/* reaction-prosthesis renderer: generic svg composition from
   catalog data. panels carry fill + pattern + glyph + label so no
   meaning rides on color alone. same renderer in page, contact
   sheet, storyboard, and the static fallback. */
(function (root) {
  "use strict";
  var core = root.RP_CORE ||
    (typeof require !== "undefined" ? require("./core.js") : null);

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  var PATTERNS =
    '<pattern id="rp-hatch" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<rect width="18" height="18" fill="none"/><rect width="7" height="18" fill="rgba(0,0,0,0.28)"/></pattern>' +
    '<pattern id="rp-diag" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">' +
    '<rect width="26" height="26" fill="none"/><rect width="5" height="26" fill="rgba(255,255,255,0.20)"/></pattern>' +
    '<pattern id="rp-dots" width="34" height="34" patternUnits="userSpaceOnUse">' +
    '<circle cx="9" cy="9" r="5" fill="rgba(255,255,255,0.18)"/></pattern>' +
    '<pattern id="rp-grid" width="40" height="40" patternUnits="userSpaceOnUse">' +
    '<path d="M40 0H0V40" fill="none" stroke="rgba(0,0,0,0.25)" stroke-width="3"/></pattern>';

  var FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

  function panelSvg(p) {
    var out = '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w +
      '" height="' + p.h + '" fill="' + esc(p.fill) + '"/>';
    if (p.pattern && p.pattern !== "none") {
      out += '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w +
        '" height="' + p.h + '" fill="url(#rp-' + esc(p.pattern) + ')"/>';
    }
    out += '<rect x="' + (p.x + 3) + '" y="' + (p.y + 3) + '" width="' +
      (p.w - 6) + '" height="' + (p.h - 6) +
      '" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="5"/>';
    if (p.glyph) {
      var gs = Math.min(150, Math.max(48, p.h * 0.34));
      out += '<text x="' + (p.x + p.w / 2) + '" y="' + (p.y + p.h / 2) +
        '" font-family="' + FONT + '" font-size="' + gs +
        '" font-weight="800" fill="rgba(255,255,255,0.30)" ' +
        'text-anchor="middle" dominant-baseline="central">' +
        esc(p.glyph) + "</text>";
    }
    if (p.label) {
      out += '<g><rect x="' + (p.x + 14) + '" y="' + (p.y + 14) +
        '" width="' + (p.label.length * 15 + 26) + '" height="38" rx="19" ' +
        'fill="rgba(0,0,0,0.62)"/>' +
        '<text x="' + (p.x + 27) + '" y="' + (p.y + 40) +
        '" font-family="' + FONT + '" font-size="24" font-weight="700" ' +
        'fill="#ffffff">' + esc(p.label) + "</text></g>";
    }
    return out;
  }

  function slotSvg(slot, text) {
    if (!text) return "";
    var fit = core.fitText(text, slot, slot.size || 44);
    var lineH = fit.size * 1.15;
    var totalH = fit.lines.length * lineH;
    var startY = slot.y + (slot.h - totalH) / 2 + fit.size * 0.82;
    var cx = slot.x + slot.w / 2;
    var tspans = fit.lines.map(function (line, i) {
      return '<tspan x="' + cx + '" y="' + (startY + i * lineH) + '">' +
        esc(line) + "</tspan>";
    }).join("");
    return '<text font-family="' + FONT + '" font-size="' + fit.size +
      '" font-weight="800" fill="#ffffff" stroke="rgba(0,0,0,0.85)" ' +
      'stroke-width="' + Math.max(3, fit.size / 9) +
      '" paint-order="stroke" stroke-linejoin="round" ' +
      'text-anchor="middle">' + tspans + "</text>";
  }

  // slot presets for imported images
  function presetSlots(preset, w, h) {
    w = w || 800; h = h || 800;
    if (preset === "top") {
      return [{ role: "top", label: "top text", x: 40, y: 30,
                w: w - 80, h: h * 0.28, size: 52, default: "{text}" }];
    }
    if (preset === "bottom") {
      return [{ role: "bottom", label: "bottom text", x: 40,
                y: h * 0.68, w: w - 80, h: h * 0.28, size: 52,
                default: "{text}" }];
    }
    if (preset === "two-panel") {
      return [
        { role: "top", label: "top text", x: 40, y: 30, w: w - 80,
          h: h * 0.3, size: 50, default: "{text}" },
        { role: "bottom", label: "bottom text", x: 40, y: h * 0.66,
          w: w - 80, h: h * 0.3, size: 50, default: "" }];
    }
    return [{ role: "free", label: "caption", x: 40, y: h * 0.7,
              w: w - 80, h: h * 0.26, size: 50, default: "{text}" }];
  }

  // superimposed beat text (oz dec 23): impact-style or clean
  // caption, composited into the image. bottom band with scrim +
  // outline so legibility never rides on color alone, and the
  // center (faces/detail) stays uncovered where avoidable.
  function overlaySvg(text, style, w, h) {
    if (!text) return "";
    var bandH = h * 0.30, bandY = h - bandH;
    var box = { w: w - 80, h: bandH - 36 };
    var shown = style === "impact"
      ? String(text).toUpperCase() : String(text);
    var fit = core.fitText(shown, box, style === "impact" ? 54 : 40);
    var lineH = fit.size * 1.15;
    var totalH = fit.lines.length * lineH;
    var startY = bandY + (bandH - totalH) / 2 + fit.size * 0.82;
    var tspans = fit.lines.map(function (line, i) {
      return '<tspan x="' + (w / 2) + '" y="' +
        (startY + i * lineH) + '">' + esc(line) + "</tspan>";
    }).join("");
    var scrim = style === "clean"
      ? '<rect x="24" y="' + (bandY + 10) + '" width="' + (w - 48) +
        '" height="' + (bandH - 20) + '" rx="18" ' +
        'fill="rgba(0,0,0,0.72)"/>'
      : '<rect x="0" y="' + bandY + '" width="' + w + '" height="' +
        bandH + '" fill="rgba(0,0,0,0.38)"/>';
    return scrim + '<text font-family="' + FONT +
      '" font-size="' + fit.size + '" font-weight="' +
      (style === "impact" ? "900" : "700") +
      '" fill="#ffffff" stroke="rgba(0,0,0,0.9)" stroke-width="' +
      Math.max(3, fit.size / 8) +
      '" paint-order="stroke" stroke-linejoin="round" ' +
      'text-anchor="middle">' + tspans + "</text>";
  }

  // archetype + slotText {role: text} -> standalone svg string.
  // imported archetypes carry imageHref (data url) as background.
  // opts.overlayText + opts.overlayStyle composite beat text on top.
  function buildSvg(a, slotText, opts) {
    opts = opts || {};
    var w = a.w || 800, h = a.h || 800;
    var body = "";
    if (a.imageHref) {
      body += '<image href="' + a.imageHref + '" x="0" y="0" width="' +
        w + '" height="' + h + '" preserveAspectRatio="xMidYMid slice"/>';
    }
    (a.panels || []).forEach(function (p) { body += panelSvg(p); });
    (a.slots || []).forEach(function (s) {
      body += slotSvg(s, (slotText || {})[s.role]);
    });
    if (opts.overlayText) {
      body += overlaySvg(opts.overlayText,
        opts.overlayStyle || "impact", w, h);
    }
    if (opts.watermark !== false) {
      body += '<text x="' + (w - 16) + '" y="' + (h - 14) +
        '" font-family="' + FONT + '" font-size="20" font-weight="600" ' +
        'fill="rgba(255,255,255,0.75)" stroke="rgba(0,0,0,0.6)" ' +
        'stroke-width="3" paint-order="stroke" text-anchor="end">' +
        "reaction-prosthesis</text>";
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w +
      " " + h + '" width="' + w + '" height="' + h + '" role="img" ' +
      'aria-label="' + esc(a.name || a.id) + '"><defs>' + PATTERNS + "</defs>" +
      '<rect width="' + w + '" height="' + h + '" fill="#101418"/>' +
      body + "</svg>";
  }

  var api = { buildSvg: buildSvg, presetSlots: presetSlots, esc: esc };
  root.RP_RENDER = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
