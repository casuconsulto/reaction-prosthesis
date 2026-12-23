/* reaction-prosthesis core: pure logic, no dom.
   parser, beat grouping, transparent scorer, chat-log assignment.
   loaded as a classic script in the browser (window.RP_CORE) and
   required directly by node tests. */
(function (root) {
  "use strict";

  var FUNCTIONS = ["agree", "mock", "deflect", "escalate", "concede",
    "callout", "self-own", "celebrate", "cope", "disbelief",
    "approval", "disgust", "confusion", "threat", "affection",
    "dismissal", "panic", "calm"];
  var REGISTERS = ["wholesome", "deadpan", "unhinged", "spicy",
    "in-group", "crude", "absurd"];
  var TARGETS = ["self", "them", "situation", "nobody"];

  var EMOTION_WORDS = ["love", "hate", "angry", "furious", "amazing",
    "terrible", "awful", "perfect", "disaster", "panic", "finally",
    "never", "always", "worst", "best", "insane", "ridiculous",
    "shocked", "surprised", "sorry", "please", "help", "wow", "yes",
    "no", "wait", "what", "why", "how", "broken", "fixed", "won",
    "lost", "dead", "alive", "fire", "chaos", "calm", "tired"];
  var LOGISTICS_WORDS = ["ok", "okay", "sure", "yeah", "yep", "lol",
    "haha", "brb", "gtg", "thanks", "thx", "np", "k", "cool",
    "sounds good", "see you", "tomorrow", "later", "morning"];

  function tokenize(text) {
    return String(text || "").toLowerCase()
      .replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
  }

  /* ---------- chat log parsing ---------- */

  // paste-a-conversation parsing (oz dec 23): name: text,
  // [time] name: text, whatsapp "[12/23/26, 5:37:12 PM] name: text"
  // and "12/23/26, 17:37 - name: text", discord "name — Today at
  // 5:37 PM" headers with following lines, messenger-ish
  // "name: text" with trailing times. system lines are skipped.
  // plain lines with no recognized speaker anywhere fall back to
  // alternating person 1 / person 2 (parse preview is editable).
  var SYSTEM_LINE = /^(messages (and calls )?are end-to-end encrypted|.*\b(joined|left|added|removed|created the group|changed the subject)\b.*|this message was deleted|you deleted this message|<media omitted>|image omitted|sticker omitted)$/i;
  function speakerOk(name) {
    // display names carry periods and titles ("Ms. Reginald P.
    // Roopzington II", oz dec 23 phone eyeball rendered unknown):
    // allow abbreviation periods, up to 6 words / 60 chars. a
    // sentence before a colon still fails on commas/semicolons/
    // terminal punctuation or word count.
    return name && name.length <= 60 && !/[!?;,]/.test(name) &&
      !/\.\s+[a-z]/.test(name) &&
      name.split(/\s+/).length <= 6;
  }
  function parseLog(text) {
    var lines = String(text || "").split(/\r?\n/);
    var turns = [];
    var headerSpeaker = null; // discord export header mode
    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      if (SYSTEM_LINE.test(line)) return;
      var m;
      // whatsapp bracketed: [12/23/26, 5:37:12 PM] name: text
      m = line.match(/^\[([^\]]+)\]\s*([^:]{1,60}):\s+(.+)$/);
      if (m && speakerOk(m[2].trim())) {
        headerSpeaker = null;
        turns.push({ speaker: m[2].trim(), text: m[3].trim(),
                     time: m[1].trim() });
        return;
      }
      // whatsapp dashed: 12/23/26, 17:37 - name: text
      m = line.match(/^(\d{1,2}\/\d{1,2}\/\d{2,4},?\s+[\d:apmAPM ]+?)\s+-\s+([^:]{1,60}):\s+(.+)$/);
      if (m && speakerOk(m[2].trim())) {
        headerSpeaker = null;
        turns.push({ speaker: m[2].trim(), text: m[3].trim(),
                     time: m[1].trim() });
        return;
      }
      // discord header: name — Today at 5:37 PM / name — 12/23/2026
      m = line.match(/^(.{1,60}?)\s+[—–-]\s+(today|yesterday|\d{1,2}\/\d{1,2}\/\d{2,4})\b.*$/i);
      if (m && speakerOk(m[1].trim()) && !/:/.test(m[1])) {
        headerSpeaker = m[1].trim();
        return;
      }
      // [12:03] name: text / 12:03 name: text / name: text
      var stripped = line
        .replace(/^\[\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\]\s*/i, "")
        .replace(/^\d{1,2}:\d{2}(?::\d{2})?\s+(?=[^:]{1,60}:)/, "");
      m = stripped.match(/^([^:]{1,60}):\s+(.+)$/);
      if (m && speakerOk(m[1].trim())) {
        headerSpeaker = null;
        turns.push({ speaker: m[1].trim(),
                     text: m[2].trim().replace(/\s+\d{1,2}:\d{2}\s*(am|pm)$/i, "") });
        return;
      }
      if (headerSpeaker) {
        turns.push({ speaker: headerSpeaker, text: line });
        return;
      }
      turns.push({ speaker: "unknown", text: line });
    });
    var known = turns.some(function (t) { return t.speaker !== "unknown"; });
    if (!known && turns.length >= 2) {
      turns.forEach(function (t, i) {
        t.speaker = i % 2 === 0 ? "person 1" : "person 2";
        t.guessedSpeaker = true;
      });
    }
    return turns;
  }

  // a beat can be multiple images (oz dec 23): long or multi-part
  // beats split into a sequence the sender sends, chunked on
  // sentence boundaries, capped so it stays a sequence not a flood.
  function splitBeatText(text, maxChars, maxParts) {
    maxChars = maxChars || 150;
    maxParts = maxParts || 4;
    var t = String(text || "").trim();
    var sentences = t.split(/(?<=[.!?…])\s+/).filter(Boolean);
    if (t.length <= 190 && sentences.length < 4) return [t];
    var parts = [], cur = "";
    sentences.forEach(function (s) {
      if (cur && (cur + " " + s).length > maxChars) {
        parts.push(cur); cur = s;
      } else {
        cur = cur ? cur + " " + s : s;
      }
    });
    if (cur) parts.push(cur);
    if (parts.length > maxParts) {
      var head = parts.slice(0, maxParts - 1);
      head.push(parts.slice(maxParts - 1).join(" "));
      parts = head;
    }
    return parts.length ? parts : [t];
  }

  // consecutive same-speaker turns merge into one beat.
  function groupBeats(turns) {
    var beats = [];
    turns.forEach(function (t) {
      var last = beats[beats.length - 1];
      if (last && last.speaker === t.speaker) {
        last.texts.push(t.text);
        last.text = last.texts.join(" ");
      } else {
        beats.push({ speaker: t.speaker, texts: [t.text], text: t.text });
      }
    });
    beats.forEach(function (b, i) { b.index = i; });
    return beats;
  }

  /* ---------- salience: is this beat worth an image? ---------- */

  function salience(beat, catalog) {
    var text = beat.text;
    var tokens = tokenize(text);
    var score = 0, reasons = [];
    if (tokens.length >= 4) { score += 1; reasons.push("substantive length"); }
    if (tokens.length >= 10) { score += 1; }
    if (/[!?]/.test(text)) { score += 1; reasons.push("punctuation energy"); }
    if (/[!?]{2,}/.test(text)) { score += 1; }
    var caps = text.replace(/[^A-Za-z]/g, "");
    if (caps.length >= 6 && caps === caps.toUpperCase()) {
      score += 2; reasons.push("all caps");
    }
    var emo = tokens.filter(function (t) {
      return EMOTION_WORDS.indexOf(t) >= 0;
    });
    if (emo.length) {
      score += Math.min(2, emo.length);
      reasons.push("charged words: " + emo.slice(0, 3).join(", "));
    }
    var lower = text.toLowerCase();
    var logistics = LOGISTICS_WORDS.some(function (w) {
      return lower === w || lower === w + "." || lower === w + "!";
    });
    if (logistics || tokens.length <= 2) {
      score -= 3; reasons.push("short/logistics");
    }
    if (catalog) {
      var best = rankCandidates(catalog, { context: text }, {})[0];
      if (best && best.score >= 4) {
        score += 1; reasons.push("strong archetype match: " +
          (best.archetype.name || best.archetype.id));
      }
    }
    return { score: score, reasons: reasons, silent: score < 2 };
  }


  /* ---------- tiered catalog (oz dec 22 2026) ----------
     use what's available, agnostic to whether the data store is
     in flight or fully set up; if things change mid-operation it
     still functions with what it's got. tiers: seed archetypes
     always present -> classified collection merged when reachable
     -> archetype families / corrections overlay when present.
     every field beyond id is optional; partial classification,
     missing archetype family, and unratified labels are
     first-class. scoring degrades per missing signal. */

  function present(v) {
    return v !== undefined && v !== null && v !== "" &&
      !(Array.isArray(v) && v.length === 0);
  }

  // one raw entry from any tier -> scorer-shaped entry, or null if
  // it has no usable identity. classification overlay precedence:
  // oz-corrected > identity v2 suggested > v1 suggested > top-level.
  function normalizeEntry(raw, source) {
    if (!raw || typeof raw !== "object") return null;
    var id = raw.id || (raw.hash ? "imported-" + String(raw.hash).slice(0, 12)
                                  : null);
    if (!id) return null;
    var cls = raw.classification || {};
    var v2 = (cls.v2 && cls.v2.suggested) || {};
    var corrected = cls.corrected || {};
    // retrieval labels derived from descriptions (oz dec 23):
    // corrected > derived > v2 > v1.
    var derived = (cls.derived && cls.derived.suggested) || {};
    function pick(field) {
      if (present(corrected[field])) return corrected[field];
      if (present(derived[field])) return derived[field];
      if (present(v2[field])) return v2[field];
      if (present(raw[field])) return raw[field];
      if (cls.suggested && present(cls.suggested[field])) {
        return cls.suggested[field];
      }
      return undefined;
    }
    var name = pick("name") || v2.archetype || raw.name || null;
    var family = raw.archetype && typeof raw.archetype === "object"
      ? raw.archetype : null;
    // description-first tiers (oz dec 22): detailed description +
    // multi-membership families derived from it; all optional.
    var families = Array.isArray(raw.families) ? raw.families : [];
    var primaryFamily = raw.primary_family ||
      (family && family.name) || null;
    var desc = raw.description && typeof raw.description === "object"
      ? raw.description : null;
    // wide template family (oz dec 23): normalized slot geometry
    // becomes real text slots for arbitrary text.
    var template = raw.template && typeof raw.template === "object"
      ? raw.template : null;
    var slots = raw.slots || [];
    if (template && Array.isArray(template.slots) &&
        template.slots.length &&
        (slots.length <= 1)) {
      var tw = raw.w || 800, th = raw.h || 800;
      slots = template.slots.map(function (s, i) {
        return { role: s.role, label: s.label || s.role,
                 x: Math.round(s.x * tw), y: Math.round(s.y * th),
                 w: Math.round(s.w * tw), h: Math.round(s.h * th),
                 size: 50, default: i === 0 ? "{text}" : "" };
      });
    }
    return {
      id: id,
      name: name ? String(name) : null,
      kind: pick("kind") || "other",
      functions: pick("functions") || [],
      register: pick("register") || null,
      target: pick("target") || null,
      intensity: present(pick("intensity")) ? pick("intensity") : null,
      keywords: pick("keywords") || [],
      situations: pick("situations") || raw.situations || [],
      visible_text: pick("visible_text") || "",
      w: raw.w || null, h: raw.h || null,
      template: template,
      slots: slots,
      slotPreset: raw.slotPreset || null,
      panels: raw.panels || null,
      palette: raw.palette || null,
      imageHref: raw.imageHref || raw.image || null,
      thumbnail: raw.thumbnail || null,
      archetypeFamily: family,
      families: families,
      primaryFamily: primaryFamily,
      // external-reference subtypes (tools/enrich): known variant
      // of a family, cue-matched with provenance; optional.
      subtypes: Array.isArray(raw.subtypes) ? raw.subtypes : [],
      description: desc ? (desc.description || null)
        : (typeof raw.description === "string"
           ? raw.description : null),
      characters: desc && desc.characters ? desc.characters : [],
      ratified: !!cls.ratified,
      confidence: present(pick("confidence")) ? pick("confidence") : null,
      source: source || raw.source || "catalog",
      raw: raw
    };
  }

  function normalizeCatalog(list, source) {
    var out = [];
    (list || []).forEach(function (raw) {
      var e = normalizeEntry(raw, source);
      if (e) out.push(e);
    });
    return out;
  }

  // merge tiers by id; later tiers win field-by-field only where
  // they actually carry a value, so a partial overlay never erases
  // a fuller earlier entry. local state (corrections) lives
  // outside the catalog and is untouched by a mid-session re-merge.
  function mergeCatalogs() {
    var byId = {}, order = [];
    Array.prototype.forEach.call(arguments, function (tier) {
      (tier || []).forEach(function (entry) {
        if (!entry || !entry.id) return;
        if (!byId[entry.id]) {
          byId[entry.id] = Object.assign({}, entry);
          order.push(entry.id);
          return;
        }
        var cur = byId[entry.id];
        Object.keys(entry).forEach(function (k) {
          if (k === "raw") {
            cur.raw = Object.assign({}, cur.raw || {}, entry.raw || {});
          } else if (present(entry[k])) {
            cur[k] = entry[k];
          }
        });
      });
    });
    return order.map(function (id) { return byId[id]; });
  }

  // one candidate per archetype family in a ranked list: the best
  // instance represents the family, siblings follow after all
  // distinct families. entries without a family are their own.
  function dedupeByFamily(ranked) {
    var seen = {}, first = [], rest = [];
    ranked.forEach(function (r) {
      var fam = r.archetype.archetypeFamily;
      var key = r.archetype.primaryFamily ||
        (fam ? (fam.id || fam.name) : null);
      if (key && seen[key]) { rest.push(r); return; }
      if (key) seen[key] = true;
      first.push(r);
    });
    return first.concat(rest);
  }

  /* ---------- transparent scorer ---------- */

  // opts: {context, intent (function), register, target, intensity}
  // corrections: {archetypeId: {up, down, notThis}}
  function scoreArchetype(a, opts, corrections) {
    opts = opts || {};
    var score = 0, why = [];
    var context = " " + String(opts.context || "").toLowerCase() + " ";
    // phrase match on word boundaries: keyword "me" must not
    // fire inside "welcome" (oz fixture dec 23).
    function containsPhrase(phrase) {
      var p = String(phrase || "").toLowerCase().trim();
      if (!p) return false;
      var i = context.indexOf(p);
      while (i >= 0) {
        var before = context.charAt(i - 1), after = context.charAt(i + p.length);
        if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true;
        i = context.indexOf(p, i + 1);
      }
      return false;
    }
    var hits = [];
    (a.keywords || []).forEach(function (kw) {
      if (containsPhrase(kw)) hits.push(kw);
    });
    if (hits.length) {
      score += hits.length * 2;
      why.push("keywords: " + hits.join(", "));
    }
    var famNames = (a.families || []).map(function (f) {
      return typeof f === "string" ? f : f.family;
    }).filter(Boolean);
    if (a.archetypeFamily && a.archetypeFamily.name) {
      famNames.push(a.archetypeFamily.name);
    }
    var famHit = famNames.filter(function (n) {
      return containsPhrase(n);
    })[0];
    if (famHit) {
      score += 3; why.push("family: " + famHit);
    }
    var subHit = (a.subtypes || []).filter(function (s) {
      return s && s.subtype && s.subtype !== "variant-unknown" &&
        containsPhrase(s.subtype);
    })[0];
    if (subHit) {
      score += 3;
      why.push("subtype: " + subHit.subtype +
               " (" + subHit.family + ")");
    } else if (famHit) {
      var famSub = (a.subtypes || []).filter(function (s) {
        return s && s.family === famHit &&
          s.subtype && s.subtype !== "variant-unknown";
      })[0];
      if (famSub) why.push("subtype: " + famSub.subtype);
    }
    if (a.template && /\b(template|caption|macro|fill in|arbitrary text)\b/
        .test(context)) {
      score += 3;
      why.push("template: " + a.template.subtype);
    }
    var charHit = (a.characters || []).filter(function (n) {
      return n && containsPhrase(n);
    })[0];
    if (charHit) {
      score += 3; why.push("character: " + charHit);
    }
    if (a.visible_text &&
        containsPhrase(a.visible_text) &&
        a.visible_text.length >= 4) {
      score += 2; why.push("visible text match");
    }
    // situational tags (when you'd send it): tag words in context
    var ctxTokens = {};
    tokenize(opts.context).forEach(function (t) {
      if (t.length > 2) ctxTokens[t] = true;
    });
    var sitHits = (a.situations || []).filter(function (s) {
      return String(s).split("-").some(function (w) {
        return w.length > 2 && ctxTokens[w];
      });
    });
    if (sitHits.length) {
      score += Math.min(6, sitHits.length * 2.5);
      why.push("situation: " + sitHits.join(", "));
    }
    // description token overlap: the rich source, capped so it
    // breaks ties rather than drowning label signals.
    if (a.description) {
      var seen = {}, overlap = 0;
      tokenize(a.description).forEach(function (t) {
        if (t.length > 3 && ctxTokens[t] && !seen[t]) {
          seen[t] = true; overlap += 1;
        }
      });
      if (overlap) {
        score += Math.min(4, overlap * 0.8);
        why.push("description match ×" + overlap);
      }
    }
    // semantic similarity when an embedding index + query vector
    // are reachable (opts.semantic: {id: cosine}); absent = the
    // label/heuristic path above carries it (agnostic principle).
    if (opts.semantic && opts.semantic[a.id] != null) {
      var sim = opts.semantic[a.id];
      score += sim * 10;
      why.push("semantic " + sim.toFixed(2));
    }
    if (opts.intent && (a.functions || []).indexOf(opts.intent) >= 0) {
      score += 4; why.push("function: " + opts.intent);
    }
    if (opts.register && a.register === opts.register) {
      score += 2; why.push("register: " + opts.register);
    }
    if (opts.target && a.target === opts.target) {
      score += 1.5; why.push("target: " + opts.target);
    }
    if (opts.intensity && a.intensity != null) {
      var d = Math.abs(a.intensity - opts.intensity);
      if (d === 0) { score += 1; why.push("intensity match"); }
      else if (d >= 3) { score -= 1.5; why.push("intensity far off"); }
    }
    var c = (corrections || {})[a.id];
    if (c) {
      var w = Math.min(6, (c.up || 0) * 2) - Math.min(9, (c.down || 0) * 3)
              - Math.min(15, (c.notThis || 0) * 5);
      if (w !== 0) {
        score += w;
        why.push("your corrections: " + (w > 0 ? "+" : "") + w);
      }
    }
    return { archetype: a, score: score, why: why };
  }

  function rankCandidates(catalog, opts, corrections) {
    var ranked = (catalog || []).map(function (a) {
      return scoreArchetype(a, opts, corrections);
    }).sort(function (x, y) {
      return y.score - x.score ||
        String(x.archetype.id).localeCompare(String(y.archetype.id));
    });
    return dedupeByFamily(ranked);
  }

  /* ---------- slot text ---------- */

  function extractPhrase(text, maxLen) {
    maxLen = maxLen || 64;
    var t = String(text || "").trim().replace(/\s+/g, " ");
    // prefer the first clause with some meat on it
    var clauses = t.split(/(?<=[.!?])\s+|;\s+| — | - /).filter(Boolean);
    var pick = clauses.find(function (c) { return c.length >= 8; }) || t;
    pick = pick.replace(/[.!?]+$/, "");
    if (pick.length > maxLen) {
      pick = pick.slice(0, maxLen).replace(/\s+\S*$/, "") + "…";
    }
    return pick.toLowerCase();
  }

  // fill an archetype's slots from context text: {text} placeholders
  // get the extracted phrase; if no slot asks for it, the first slot
  // does. everything stays editable in the ui.
  function fillSlots(a, contextText) {
    var phrase = extractPhrase(contextText);
    var used = false;
    var out = {};
    (a.slots || []).forEach(function (s) {
      if (s.default && s.default.indexOf("{text}") >= 0) {
        out[s.role] = s.default.replace("{text}", phrase);
        used = true;
      } else {
        out[s.role] = s.default || "";
      }
    });
    if (!used && (a.slots || []).length && phrase) {
      out[a.slots[0].role] = phrase;
    }
    return out;
  }

  /* ---------- chat-log assignment ---------- */

  // sequential assignment with speaker consistency, repetition
  // penalty, and a deliberate-callback allowance: if a beat repeats
  // a distinctive phrase from an earlier beat, reusing that beat's
  // archetype is a callback, not a repeat, and is labeled as such.
  function distinctivePhrases(text) {
    var tokens = tokenize(text).filter(function (t) { return t.length >= 5; });
    var phrases = [];
    for (var i = 0; i + 1 < tokens.length; i++) {
      phrases.push(tokens[i] + " " + tokens[i + 1]);
    }
    return phrases;
  }

  function assignBeats(beats, catalog, corrections, opts) {
    opts = opts || {};
    var usedCount = {};       // archetypeId -> times assigned
    var lastUsedAt = {};      // archetypeId -> beat index
    var speakerArchetypes = {}; // speaker -> {archetypeId: count}
    var speakerRegisters = {};  // speaker -> {register: count}
    var phraseToArchetype = {}; // distinctive phrase -> archetypeId

    // expand long/multi-part beats into an image sequence
    var expanded = [];
    beats.forEach(function (beat) {
      var parts = opts.noSplit ? [beat.text] : splitBeatText(beat.text);
      parts.forEach(function (part, pi) {
        expanded.push({
          speaker: beat.speaker, texts: [part], text: part,
          index: expanded.length, part: pi, partCount: parts.length,
          beatIndex: beat.index != null ? beat.index : expanded.length
        });
      });
    });

    return expanded.map(function (beat) {
      var sal = salience(beat, catalog);
      if (beat.partCount > 1) sal.silent = false;
      // oz dec 23: each beat replaced by default; silence is
      // opt-in (opts.allowSilence), never the surprise. salience
      // still computed and shown when silence is chosen.
      if (sal.silent && opts.allowSilence && !opts.forceAll) {
        return { beat: beat, silent: true, salience: sal,
                 candidates: [], chosen: null };
      }
      var phrases = distinctivePhrases(beat.text);
      var callbackId = null;
      phrases.forEach(function (p) {
        if (phraseToArchetype[p]) callbackId = phraseToArchetype[p];
      });

      var ranked = rankCandidates(catalog,
        { context: beat.text, register: opts.register,
          semantic: opts.semanticByBeat
            ? opts.semanticByBeat[beat.index] : undefined },
        corrections)
        .map(function (r) {
          var score = r.score, why = r.why.slice();
          var id = r.archetype.id;
          var mine = (speakerArchetypes[beat.speaker] || {})[id] || 0;
          if (mine > 0) {
            score += 1.5;
            why.push("speaker consistency: " + beat.speaker +
                     " has used this before");
          }
          // register continuity: a speaker keeps their voice
          var regs = speakerRegisters[beat.speaker] || {};
          if (r.archetype.register && regs[r.archetype.register]) {
            score += 1.25;
            why.push("register continuity: " + beat.speaker +
                     " runs " + r.archetype.register);
          }
          // template family (oz dec 23): images built to carry
          // arbitrary text are first-class when the beat wants
          // superimposed text, slot geometry respected by renderer.
          var isTemplate = r.archetype.kind === "template" ||
            (r.archetype.slots && r.archetype.slots.length > 0);
          if (isTemplate && (opts.preferTemplates ||
              beat.text.length >= 40)) {
            score += opts.preferTemplates ? 3 : 1;
            why.push("template: carries superimposed text in " +
              (r.archetype.slots || []).length + " slot(s)");
          }
          var used = usedCount[id] || 0;
          if (used > 0) {
            if (callbackId === id) {
              score += 3;
              why.push("deliberate callback: phrase repeats an earlier beat");
            } else {
              var gap = beat.index - (lastUsedAt[id] || 0);
              var penalty = used * 4 + (gap <= 2 ? 3 : 0);
              score -= penalty;
              why.push("repetition penalty: −" + penalty +
                       " (used " + used + "× already)");
            }
          }
          return { archetype: r.archetype, score: score, why: why,
                   callback: callbackId === id && used > 0 };
        })
        .sort(function (x, y) {
          return y.score - x.score ||
            x.archetype.id.localeCompare(y.archetype.id);
        });

      var chosen = ranked[0];
      if (chosen) {
        var id = chosen.archetype.id;
        usedCount[id] = (usedCount[id] || 0) + 1;
        lastUsedAt[id] = beat.index;
        speakerArchetypes[beat.speaker] =
          speakerArchetypes[beat.speaker] || {};
        speakerArchetypes[beat.speaker][id] =
          (speakerArchetypes[beat.speaker][id] || 0) + 1;
        if (chosen.archetype.register) {
          speakerRegisters[beat.speaker] =
            speakerRegisters[beat.speaker] || {};
          var reg = chosen.archetype.register;
          speakerRegisters[beat.speaker][reg] =
            (speakerRegisters[beat.speaker][reg] || 0) + 1;
        }
        phrases.forEach(function (p) { phraseToArchetype[p] = id; });
      }
      return { beat: beat, silent: false, salience: sal,
               candidates: ranked.slice(0, 5), chosen: chosen,
               slotText: chosen ? fillSlots(chosen.archetype, beat.text) : {} };
    });
  }

  /* ---------- text fitting (pure; renderer consumes) ---------- */

  function wrapText(text, maxChars) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    var lines = [], line = "";
    words.forEach(function (w) {
      if (!line) { line = w; }
      else if ((line + " " + w).length <= maxChars) { line += " " + w; }
      else { lines.push(line); line = w; }
    });
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  }

  // pick a font size so wrapped text fits the slot box, roughly:
  // avg glyph width ~0.52em for the system stack at these weights.
  function fitText(text, box, baseSize) {
    var size = baseSize || 44;
    for (var s = size; s >= 16; s -= 2) {
      var maxChars = Math.max(4, Math.floor(box.w / (s * 0.52)));
      var lines = wrapText(text, maxChars);
      if (lines.length * s * 1.15 <= box.h) {
        return { size: s, lines: lines };
      }
    }
    var maxChars2 = Math.max(4, Math.floor(box.w / (16 * 0.52)));
    return { size: 16, lines: wrapText(text, maxChars2) };
  }

  /* ---------- import helpers (pure; app.js does the dom work) ---------- */

  // fit w×h inside maxDim, preserving aspect; never upscale.
  function fitWithin(w, h, maxDim) {
    maxDim = maxDim || 1200;
    if (!w || !h) return { w: 0, h: 0, scaled: false };
    var scale = Math.min(1, maxDim / Math.max(w, h));
    return {
      w: Math.max(1, Math.round(w * scale)),
      h: Math.max(1, Math.round(h * scale)),
      scaled: scale < 1
    };
  }

  function cleanImportName(filename) {
    var name = String(filename || "").replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    return name || "imported template";
  }

  // cheap duplicate identity before any bytes are read: name + size.
  function importDedupeKey(file) {
    return String(file && file.name || "").toLowerCase() + "|" +
      (file && file.size || 0);
  }

  // partition an incoming file list against keys already stored (and
  // repeats inside the batch itself). files are {name, size, type}.
  function planImport(files, existingKeys) {
    var seen = {};
    (existingKeys || []).forEach(function (k) { seen[k] = true; });
    var plan = { accept: [], duplicates: [], nonImages: [] };
    Array.prototype.forEach.call(files || [], function (f) {
      if (!f.type || f.type.indexOf("image/") !== 0) {
        plan.nonImages.push(f);
        return;
      }
      var key = importDedupeKey(f);
      if (seen[key]) { plan.duplicates.push(f); return; }
      seen[key] = true;
      plan.accept.push(f);
    });
    return plan;
  }

  // small gifs keep their animation: store the original bytes.
  // anything bigger goes through canvas downscale like the rest.
  function keepGifAsIs(file, maxBytes) {
    return !!file && file.type === "image/gif" &&
      file.size <= (maxBytes || 2000000);
  }

  var api = {
    FUNCTIONS: FUNCTIONS, REGISTERS: REGISTERS, TARGETS: TARGETS,
    tokenize: tokenize, parseLog: parseLog, groupBeats: groupBeats,
    splitBeatText: splitBeatText,
    salience: salience, scoreArchetype: scoreArchetype,
    rankCandidates: rankCandidates, extractPhrase: extractPhrase,
    fillSlots: fillSlots, assignBeats: assignBeats,
    wrapText: wrapText, fitText: fitText,
    normalizeEntry: normalizeEntry, normalizeCatalog: normalizeCatalog,
    mergeCatalogs: mergeCatalogs, dedupeByFamily: dedupeByFamily,
    fitWithin: fitWithin, cleanImportName: cleanImportName,
    importDedupeKey: importDedupeKey, planImport: planImport,
    keepGifAsIs: keepGifAsIs
  };
  root.RP_CORE = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
