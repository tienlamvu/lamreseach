// ============================================================================
// English Writing Studio — Phase 2 Power Tools (v449)
//   1. Contextual Double-Click Synonym Lookup (Curated Academic/General
//      Thesaurus + optional live Datamuse API enrichment with offline fallback)
//   2. Optional BYOK AI Deep Rewrite & Academic Polish (Gemini / OpenAI /
//      Local Ollama + built-in zero-API-key deterministic clarity/academic polish)
//   3. Full Readability & Document Metrics Dashboard (SVG Sentence-Length
//      Histogram, Top 10 Overused Words, Category Breakdown) +
//      Editorial Review Report Export (.html / Print-PDF / .csv)
// ============================================================================

(function (global) {
  "use strict";

  const AI_SETTINGS_KEY = "ews_byok_ai_settings_v1";

  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function matchCase(orig, rep) {
    if (!orig || !rep) return rep || "";
    if (orig === orig.toUpperCase() && orig.length > 1) return rep.toUpperCase();
    if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) {
      return rep[0].toUpperCase() + rep.slice(1);
    }
    return rep;
  }

  // --------------------------------------------------------------------------
  // 1. Contextual Synonym Engine (Curated Academic/Technical/General + Datamuse)
  // --------------------------------------------------------------------------
  const CURATED_THESAURUS = {
    show:        [["demonstrate","Academic"],["reveal","Academic"],["illustrate","Academic"],["indicate","Precise"],["display","General"]],
    shows:       [["demonstrates","Academic"],["reveals","Academic"],["illustrates","Academic"],["indicates","Precise"],["exhibits","Academic"]],
    showed:      [["demonstrated","Academic"],["revealed","Academic"],["exhibited","Academic"],["indicated","Precise"]],
    shown:       [["demonstrated","Academic"],["observed","Academic"],["established","Academic"],["illustrated","Precise"]],
    use:         [["employ","Academic"],["utilize","Academic"],["apply","Precise"],["adopt","General"],["leverage","Business"]],
    used:        [["employed","Academic"],["applied","Precise"],["adopted","Academic"],["implemented","Technical"]],
    using:       [["employing","Academic"],["applying","Precise"],["via","Concise"],["through","General"]],
    make:        [["construct","Technical"],["generate","Academic"],["produce","Precise"],["create","General"],["render","Academic"]],
    makes:       [["renders","Academic"],["produces","Precise"],["yields","Academic"],["enables","Business"]],
    made:        [["fabricated","Academic"],["constructed","Technical"],["produced","Precise"],["synthesized","Academic"]],
    get:         [["obtain","Academic"],["acquire","Formal"],["achieve","Precise"],["derive","Academic"],["receive","Business"]],
    got:         [["obtained","Academic"],["acquired","Formal"],["achieved","Precise"],["derived","Academic"]],
    give:        [["provide","Academic"],["yield","Academic"],["impart","Precise"],["deliver","Business"],["offer","General"]],
    gives:       [["provides","Academic"],["yields","Academic"],["imparts","Precise"],["offers","General"]],
    find:        [["identify","Academic"],["determine","Precise"],["uncover","Vivid"],["observe","Academic"],["establish","Formal"]],
    found:       [["identified","Academic"],["observed","Academic"],["determined","Precise"],["established","Formal"]],
    big:         [["substantial","Academic"],["pronounced","Academic"],["significant","Precise"],["considerable","Formal"],["major","General"]],
    large:       [["substantial","Academic"],["considerable","Formal"],["pronounced","Academic"],["extensive","Precise"]],
    small:       [["modest","Academic"],["minor","Precise"],["marginal","Academic"],["subtle","Vivid"],["negligible","Technical"]],
    good:        [["effective","Precise"],["favorable","Academic"],["robust","Technical"],["compelling","Vivid"],["sound","Formal"]],
    bad:         [["adverse","Academic"],["detrimental","Formal"],["unfavorable","Academic"],["poor","General"],["suboptimal","Technical"]],
    important:   [["crucial","Precise"],["essential","Academic"],["pivotal","Vivid"],["critical","Technical"],["significant","Academic"]],
    interesting: [["noteworthy","Academic"],["compelling","Vivid"],["intriguing","Academic"],["remarkable","General"]],
    different:   [["distinct","Academic"],["divergent","Precise"],["varied","General"],["contrasting","Vivid"]],
    same:        [["identical","Precise"],["equivalent","Academic"],["comparable","Formal"],["consistent","General"]],
    change:      [["modulate","Academic"],["alter","Precise"],["modify","Technical"],["shift","General"],["transform","Vivid"]],
    changes:     [["modulates","Academic"],["alters","Precise"],["shifts","General"],["modifies","Technical"]],
    changed:     [["modulated","Academic"],["altered","Precise"],["modified","Technical"],["shifted","General"]],
    increase:    [["enhance","Academic"],["elevate","Formal"],["amplify","Technical"],["augment","Academic"],["boost","Business"]],
    increases:   [["enhances","Academic"],["elevates","Formal"],["amplifies","Technical"],["raises","General"]],
    increased:   [["enhanced","Academic"],["elevated","Formal"],["amplified","Technical"],["rose","Concise"]],
    decrease:    [["reduce","Academic"],["suppress","Technical"],["diminish","Formal"],["attenuate","Academic"],["lower","General"]],
    decreases:   [["reduces","Academic"],["suppresses","Technical"],["diminishes","Formal"],["lowers","General"]],
    decreased:   [["reduced","Academic"],["suppressed","Technical"],["diminished","Formal"],["declined","General"]],
    strong:      [["robust","Academic"],["pronounced","Academic"],["intense","Precise"],["substantial","Formal"],["marked","Academic"]],
    weak:        [["subtle","Vivid"],["modest","Academic"],["feeble","Vivid"],["attenuated","Technical"],["marginal","Formal"]],
    fast:        [["rapid","Academic"],["swift","Vivid"],["accelerated","Technical"],["prompt","Business"]],
    slow:        [["gradual","Academic"],["deliberate","Vivid"],["sluggish","Precise"],["measured","Formal"]],
    clear:       [["evident","Academic"],["unambiguous","Precise"],["distinct","Academic"],["lucid","Vivid"],["transparent","Business"]],
    clearly:     [["evidently","Academic"],["unambiguously","Precise"],["distinctly","Academic"],["decisively","Business"]],
    hard:        [["challenging","Formal"],["demanding","Precise"],["arduous","Vivid"],["complex","Technical"]],
    easy:        [["straightforward","Academic"],["effortless","Vivid"],["accessible","General"],["feasible","Technical"]],
    new:         [["novel","Academic"],["emerging","Academic"],["innovative","Business"],["recent","General"]],
    old:         [["conventional","Academic"],["prior","Concise"],["earlier","General"],["established","Formal"]],
    many:        [["numerous","Academic"],["multiple","Precise"],["diverse","Vivid"],["several","General"]],
    very:        [["highly","Academic"],["markedly","Academic"],["remarkably","Vivid"],["exceptionally","Formal"]],
    really:      [["genuinely","Formal"],["truly","General"],["substantially","Academic"],["noticeably","Precise"]],
    help:        [["facilitate","Academic"],["assist","Formal"],["enable","Business"],["support","General"]],
    helps:       [["facilitates","Academic"],["enables","Business"],["supports","General"],["aids","Concise"]],
    study:       [["investigate","Academic"],["examine","Academic"],["analyze","Precise"],["explore","General"]],
    investigate: [["examine","Academic"],["probe","Technical"],["explore","General"],["analyze","Precise"],["evaluate","Formal"]],
    evaluate:    [["assess","Academic"],["quantify","Technical"],["determine","Precise"],["appraise","Formal"]],
    clarify:     [["elucidate","Academic"],["resolve","Precise"],["explain","General"],["illuminate","Vivid"]],
    explain:     [["elucidate","Academic"],["account for","Formal"],["clarify","Precise"],["interpret","Academic"]],
    confirm:     [["verify","Technical"],["corroborate","Academic"],["validate","Precise"],["substantiate","Formal"]],
    suggest:     [["indicate","Academic"],["imply","Precise"],["propose","Formal"],["point to","General"]],
    suggests:    [["indicates","Academic"],["implies","Precise"],["proposes","Formal"],["reveals","Academic"]],
    think:       [["consider","Formal"],["assess","Business"],["propose","Academic"],["conclude","Precise"]],
    need:        [["require","Academic"],["necessitate","Formal"],["demand","Precise"],["warrant","Academic"]],
    needs:       [["requires","Academic"],["necessitates","Formal"],["warrants","Academic"]],
    provide:     [["offer","General"],["furnish","Formal"],["deliver","Business"],["yield","Academic"],["supply","Technical"]],
    effect:      [["impact","Business"],["influence","Academic"],["consequence","Formal"],["response","Technical"]],
    effects:     [["impacts","Business"],["influences","Academic"],["mechanisms","Technical"],["consequences","Formal"]],
    result:      [["outcome","Formal"],["finding","Academic"],["consequence","Precise"],["observation","Academic"]],
    results:     [["findings","Academic"],["outcomes","Formal"],["observations","Academic"],["data","Concise"]],
    method:      [["approach","Academic"],["methodology","Formal"],["protocol","Technical"],["strategy","Business"]],
    problem:     [["challenge","Formal"],["limitation","Academic"],["bottleneck","Technical"],["issue","General"]],
    improve:     [["enhance","Academic"],["optimize","Technical"],["refine","Precise"],["strengthen","Business"]],
    improved:    [["enhanced","Academic"],["optimized","Technical"],["refined","Precise"],["elevated","Formal"]],
    high:        [["elevated","Academic"],["superior","Formal"],["substantial","Precise"],["pronounced","Academic"]],
    low:         [["minimal","Precise"],["modest","Academic"],["reduced","Technical"],["suppressed","Academic"]],
    because:     [["since","Concise"],["as","Concise"],["given that","Formal"],["owing to the fact that","Formal"]],
    however:     [["nevertheless","Formal"],["yet","Concise"],["nonetheless","Academic"],["conversely","Precise"]],
    therefore:   [["consequently","Academic"],["thus","Concise"],["hence","Academic"],["accordingly","Formal"]],
    also:        [["furthermore","Academic"],["moreover","Formal"],["additionally","Academic"],["likewise","Precise"]],
    about:       [["regarding","Formal"],["concerning","Academic"],["approximately","Precise"],["on","Concise"]],
    work:        [["study","Academic"],["investigation","Academic"],["effort","General"],["initiative","Business"]],
    vanish:      [["disappear","General"],["diminish","Academic"],["subside","Vivid"],["dissipate","Technical"]],
    unique:      [["distinctive","Precise"],["unprecedented","Academic"],["singular","Vivid"],["exceptional","Formal"]],
    evolution:   [["progression","Academic"],["variation","Technical"],["development","General"],["trajectory","Vivid"]],
    compare:     [["contrast","Precise"],["benchmark","Technical"],["evaluate against","Academic"],["juxtapose","Vivid"]],
    compares:    [["contrasts","Precise"],["benchmarks","Technical"],["evaluates","Academic"]],
    summary:     [["overview","General"],["synthesis","Academic"],["abstract","Academic"],["recap","Business"]],
    completed:   [["finalized","Business"],["concluded","Formal"],["accomplished","Vivid"],["executed","Technical"]],
    review:      [["examine","Formal"],["evaluate","Academic"],["assess","Business"],["inspect","Technical"]],
    confirm:     [["validate","Technical"],["verify","Precise"],["corroborate","Academic"],["affirm","Formal"]],
    update:      [["briefing","Business"],["progress report","Formal"],["status note","Business"],["revision","Technical"]],
    focus:       [["concentration","Formal"],["attention","General"],["emphasis","Academic"],["precision","Vivid"]],
    habit:       [["practice","Formal"],["routine","General"],["discipline","Vivid"],["pattern","Academic"]],
    notice:      [["observe","Academic"],["perceive","Formal"],["detect","Technical"],["recognize","General"]],
    drops:       [["declines","Academic"],["falls","General"],["diminishes","Formal"],["plummets","Vivid"]],
    suffers:     [["degrades","Technical"],["declines","Academic"],["deteriorates","Formal"],["wanes","Vivid"]],
    creates:     [["fosters","Formal"],["cultivates","Vivid"],["generates","Academic"],["establishes","Business"]],
    material:    [["compound","Academic"],["system","Academic"],["substrate","Technical"],["medium","Precise"]],
    materials:   [["compounds","Academic"],["systems","Academic"],["structures","Technical"],["candidates","Academic"]],
    structure:   [["architecture","Vivid"],["configuration","Technical"],["lattice","Academic"],["framework","Formal"]],
    structures:  [["configurations","Technical"],["architectures","Vivid"],["assemblies","Academic"],["lattices","Academic"]],
    energy:      [["energetics","Academic"],["barrier","Technical"],["potential","Precise"],["magnitude","Technical"]],
    field:       [["bias","Technical"],["domain","Formal"],["regime","Academic"],["gradient","Technical"]],
    simple:      [["straightforward","Academic"],["elementary","Precise"],["concise","Formal"],["streamlined","Business"]],
    complex:     [["intricate","Vivid"],["multifaceted","Academic"],["sophisticated","Formal"],["nontrivial","Technical"]],
    likely:      [["probable","Academic"],["plausible","Academic"],["expected","Precise"],["poised","Business"]],
    mainly:      [["primarily","Academic"],["predominantly","Academic"],["chiefly","Formal"],["largely","General"]],
    mostly:      [["predominantly","Academic"],["primarily","Academic"],["largely","General"],["principally","Formal"]],
    often:       [["frequently","Academic"],["commonly","General"],["typically","Precise"],["routinely","Business"]],
    sometimes:   [["occasionally","Formal"],["periodically","Precise"],["sporadically","Academic"],["at times","General"]],
    always:      [["consistently","Academic"],["invariably","Formal"],["perpetually","Vivid"],["uniformly","Technical"]]
  };

  const synonymCache = new Map();

  async function lookupSynonyms(rawWord, opts) {
    const clean = String(rawWord || "").trim();
    const low = clean.toLowerCase();
    if (!low || low.length < 2 || !/^[a-z\-']+$/.test(low)) return [];

    // 1. Instant curated local matches (prioritize domain-appropriate tags!)
    const localRaw = CURATED_THESAURUS[low] || [];
    const results = localRaw.map(([w, tag]) => ({
      word: matchCase(clean, w),
      tag,
      source: "curated"
    }));

    const domain = (opts && opts.domain) || "general";
    if (domain === "academic") {
      results.sort((a, b) => (a.tag === "Academic" ? -1 : 0) - (b.tag === "Academic" ? -1 : 0));
    } else if (domain === "business" || domain === "cv") {
      results.sort((a, b) => (a.tag === "Business" || a.tag === "Concise" ? -1 : 0) - (b.tag === "Business" || b.tag === "Concise" ? -1 : 0));
    }

    // 2. Optional live Datamuse enrichment if online and fewer than 6 local matches
    const allowOnline = !(opts && opts.offlineOnly) && (typeof navigator === "undefined" || navigator.onLine !== false);
    if (allowOnline && results.length < 6) {
      if (synonymCache.has(low)) {
        const cached = synonymCache.get(low);
        cached.forEach(w => {
          if (!results.some(r => r.word.toLowerCase() === w.toLowerCase()) && w.toLowerCase() !== low) {
            results.push({ word: matchCase(clean, w), tag: "Contextual", source: "datamuse" });
          }
        });
      } else {
        try {
          const ctrl = typeof AbortController === "function" ? new AbortController() : null;
          const tmr = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 2200) : null;
          const resp = await fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(low)}&max=8`, {
            signal: ctrl ? ctrl.signal : undefined
          });
          if (tmr) clearTimeout(tmr);
          if (resp.ok) {
            const arr = await resp.json();
            const words = Array.isArray(arr) ? arr.map(x => x.word).filter(w => w && !w.includes(" ")) : [];
            synonymCache.set(low, words);
            words.forEach(w => {
              if (!results.some(r => r.word.toLowerCase() === w.toLowerCase()) && w.toLowerCase() !== low) {
                results.push({ word: matchCase(clean, w), tag: "Contextual", source: "datamuse" });
              }
            });
          }
        } catch (_) {
          // Graceful silent offline fallback
        }
      }
    }

    return results.slice(0, 10);
  }

  // --------------------------------------------------------------------------
  // 2. Optional BYOK AI Deep Rewrite & Academic Polish (Layer 3)
  // --------------------------------------------------------------------------
  const DEFAULT_AI_SETTINGS = {
    provider: "gemini", // "gemini" | "openai" | "ollama"
    apiKey: "",
    model: "gemini-2.0-flash",
    baseUrl: "http://localhost:11434"
  };

  function loadAiSettings() {
    try {
      const raw = localStorage.getItem(AI_SETTINGS_KEY);
      if (raw) return { ...DEFAULT_AI_SETTINGS, ...JSON.parse(raw) };
    } catch (_) {}
    return { ...DEFAULT_AI_SETTINGS };
  }

  function saveAiSettings(partial) {
    const next = { ...loadAiSettings(), ...(partial || {}) };
    try { localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(next)); } catch (_) {}
    return next;
  }

  /**
   * Deterministic zero-API-key local polish so users without an API key can
   * still get an immediate, privacy-preserving academic/clarity rewrite preview!
   */
  function runLocalDeterministicPolish(text, mode) {
    let out = String(text || "");
    const rules = [
      [/\bin order to\b/gi, "to"],
      [/\bdue to the fact that\b/gi, "because"],
      [/\bat this point in time\b/gi, "currently"],
      [/\bin the present study,?\s*we\b/gi, "Here, we"],
      [/\bit is worth noting that\s+/gi, "Notably, "],
      [/\ba large number of\b/gi, "numerous"],
      [/\ba lot of\b/gi, mode === "academic" ? "numerous" : "many"],
      [/\bvery unique\b/gi, "distinctive"],
      [/\bvery good\b/gi, mode === "academic" ? "robust" : "strong"],
      [/\bvery important\b/gi, "crucial"],
      [/\bjust wanted to\b/gi, "would like to"],
      [/\bI think maybe\b/gi, "We can"],
      [/\bI think that\b/gi, ""],
      [/\bthe the\b/gi, "the"],
      [/\ban uniform\b/gi, "a uniform"],
      [/\ba urgent\b/gi, "an urgent"]
    ];
    if (mode === "academic" || mode === "clarity") {
      rules.push(
        [/\bdon't\b/gi, "do not"],
        [/\bdoesn't\b/gi, "does not"],
        [/\bisn't\b/gi, "is not"],
        [/\baren't\b/gi, "are not"],
        [/\bcan't\b/gi, "cannot"],
        [/\bwon't\b/gi, "will not"],
        [/\bresults shows\b/gi, "results show"],
        [/\bshowed that\b/gi, "demonstrated that"],
        [/\bused to\b/gi, "employed to"],
        [/\bbig\b/gi, "substantial"]
      );
    }
    for (const [rx, rep] of rules) {
      out = out.replace(rx, (m) => matchCase(m, rep));
    }
    out = out.replace(/\s{2,}/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
    return out;
  }

  function buildRewritePrompt(text, mode, tone, goals) {
    const modeInstr = {
      clarity: "Rewrite the passage for maximum clarity and conciseness while preserving 100% of factual meaning.",
      academic: "Polish the passage into publication-grade academic/scientific prose: formal register, precise verbs, zero contractions or filler, concise phrasing.",
      tone: `Rewrite the passage to sound clearly ${tone || "Confident"} and well-structured while keeping all facts intact.`,
      flow: "Improve sentence rhythm, logical transitions, and readability without altering technical claims."
    }[mode] || "Improve clarity, grammar, and style.";

    const variant = goals && goals.variant === "uk" ? "British English (UK)" : "American English (US)";
    return `${modeInstr}
Use ${variant}.
CRITICAL RULES:
- Preserve ALL locked tokens (like ⟪EQ:0⟫, ⟪FLD:0⟫, ⟪FIG:0⟫, ⟪MATH:0⟫), LaTeX math ($...$), chemical formulas (e.g. MoSSe, Bi0.5Na0.5TiO3), numbers, units, and citations ([12–15]) EXACTLY verbatim.
- Return ONLY the rewritten text with no preamble, no markdown fences, and no commentary.

Passage:
${text}`;
  }

  async function runByokRewrite(text, opts) {
    const settings = loadAiSettings();
    const mode = (opts && opts.mode) || "clarity";
    const tone = (opts && opts.tone) || "Confident";
    const goals = (opts && opts.goals) || {};
    const useLocalOnly = Boolean(opts && opts.localOnly) || (settings.provider !== "ollama" && !settings.apiKey.trim());

    if (useLocalOnly) {
      const rewritten = runLocalDeterministicPolish(text, mode);
      return {
        ok: true,
        source: "local-polish",
        rewritten,
        changed: rewritten !== text.trim(),
        note: "Local deterministic polish (configure a Gemini, OpenAI, or Ollama key above for full generative AI rewrites)."
      };
    }

    const prompt = buildRewritePrompt(text, mode, tone, goals);

    if (settings.provider === "gemini") {
      const model = (settings.model || "gemini-2.0-flash").trim();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3 }
        })
      });
      if (!resp.ok) throw new Error(`Gemini API HTTP ${resp.status}`);
      const data = await resp.json();
      const out = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
      if (!out) throw new Error("Empty response from Gemini API.");
      return { ok: true, source: `Gemini (${model})`, rewritten: out, changed: out !== text.trim() };
    }

    if (settings.provider === "openai") {
      const model = (settings.model || "gpt-4o-mini").trim();
      const base = (settings.baseUrl && settings.baseUrl.startsWith("http") && !settings.baseUrl.includes("11434"))
        ? settings.baseUrl.replace(/\/+$/, "")
        : "https://api.openai.com/v1";
      const resp = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${settings.apiKey.trim()}`
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          messages: [
            { role: "system", content: "You are an expert scientific and editorial English copy-editor." },
            { role: "user", content: prompt }
          ]
        })
      });
      if (!resp.ok) throw new Error(`OpenAI API HTTP ${resp.status}`);
      const data = await resp.json();
      const out = data?.choices?.[0]?.message?.content?.trim();
      if (!out) throw new Error("Empty response from OpenAI API.");
      return { ok: true, source: `OpenAI (${model})`, rewritten: out, changed: out !== text.trim() };
    }

    if (settings.provider === "ollama") {
      const model = (settings.model || "llama3.2").trim();
      const base = (settings.baseUrl || "http://localhost:11434").replace(/\/+$/, "");
      const resp = await fetch(`${base}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, prompt, stream: false })
      });
      if (!resp.ok) throw new Error(`Ollama HTTP ${resp.status}`);
      const data = await resp.json();
      const out = (data && data.response || "").trim();
      if (!out) throw new Error("Empty response from Ollama.");
      return { ok: true, source: `Ollama (${model})`, rewritten: out, changed: out !== text.trim() };
    }

    throw new Error(`Unsupported provider: ${settings.provider}`);
  }

  function renderWordDiffHtml(origText, newText) {
    const a = String(origText || "").split(/(\s+)/);
    const b = String(newText || "").split(/(\s+)/);
    // Compact LCS diff for visual side-by-side preview
    const m = a.length, n = b.length;
    if (m * n > 90000) {
      return `<div class="ews-diff-preview-plain"><del>${escHtml(origText)}</del><ins>${escHtml(newText)}</ins></div>`;
    }
    const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0, j = 0, html = "";
    while (i < m || j < n) {
      if (i < m && j < n && a[i] === b[j]) {
        html += escHtml(a[i]);
        i++; j++;
      } else if (i < m && (j >= n || dp[i + 1][j] >= dp[i][j + 1])) {
        html += a[i].trim() ? `<del class="ews-rw-del">${escHtml(a[i])}</del>` : escHtml(a[i]);
        i++;
      } else {
        html += b[j].trim() ? `<ins class="ews-rw-ins">${escHtml(b[j])}</ins>` : escHtml(b[j]);
        j++;
      }
    }
    return html;
  }

  // --------------------------------------------------------------------------
  // 3. Readability & Document Metrics Dashboard + Report Exporters
  // --------------------------------------------------------------------------
  function getFleschBand(score) {
    if (score >= 80) return { label: "Easy to Read", color: "#0f766e" };
    if (score >= 60) return { label: "Standard / Clear", color: "#15803d" };
    if (score >= 45) return { label: "College / Professional", color: "#b45309" };
    if (score >= 30) return { label: "Academic / Graduate", color: "#d97706" };
    return { label: "Dense Technical / Scientific", color: "#7e22ce" };
  }

  function buildSentenceHistogramSvg(sentLengths) {
    const buckets = [
      { label: "1–10",  min: 1,  max: 10, color: "#0f766e", count: 0 },
      { label: "11–20", min: 11, max: 20, color: "#15803d", count: 0 },
      { label: "21–30", min: 21, max: 30, color: "#b45309", count: 0 },
      { label: "31–40", min: 31, max: 40, color: "#d97706", count: 0 },
      { label: "41+",   min: 41, max: 9999, color: "#dc2626", count: 0 }
    ];
    (sentLengths || []).forEach(len => {
      const b = buckets.find(bk => len >= bk.min && len <= bk.max);
      if (b) b.count++;
    });
    const maxC = Math.max(1, ...buckets.map(b => b.count));
    const W = 440, H = 138, padL = 18, padB = 26, padT = 18, chartH = H - padB - padT;
    const barW = 56, gap = 26;

    const bars = buckets.map((b, idx) => {
      const x = padL + idx * (barW + gap) + 12;
      const bh = Math.max(b.count ? 6 : 2, Math.round((b.count / maxC) * chartH));
      const y = padT + (chartH - bh);
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="6" fill="${b.color}" opacity="${b.count ? "0.9" : "0.22"}"></rect>
        <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" font-size="11" font-weight="700" fill="#1f1b16">${b.count}</text>
        <text x="${x + barW / 2}" y="${H - 8}" text-anchor="middle" font-size="11" font-weight="600" fill="#5e5449">${b.label} w</text>
      `;
    }).join("");

    return `<svg viewBox="0 0 ${W} ${H}" class="ews-hist-svg" role="img" aria-label="Sentence length distribution histogram">
      <line x1="${padL}" y1="${padT + chartH}" x2="${W - padL}" y2="${padT + chartH}" stroke="#d3c2ab" stroke-width="1"></line>
      ${bars}
    </svg>`;
  }

  function formatSec(sec) {
    if (!sec || sec < 60) return `${Math.max(0, Math.round(sec || 0))} sec`;
    const m = Math.floor(sec / 60), s = Math.round(sec % 60);
    return s ? `${m} min ${s} sec` : `${m} min`;
  }

  function buildEditorialReportHtmlDocument(state) {
    const a = state.analysis || {};
    const m = a.metrics || {};
    const counts = a.counts || {};
    const band = getFleschBand(m.fleschEase || 0);
    const histSvg = buildSentenceHistogramSvg(m.sentLengths || []);
    const nowStr = new Date().toLocaleString();

    const rowsHtml = (a.issues || []).map((it, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><span class="badge cat-${escHtml(it.category)}">${escHtml(it.category)}</span></td>
        <td><strong>${escHtml(it.title)}</strong><div class="sub">${escHtml(it.source === "languagetool" ? "LanguageTool Live" : "Local Engine")}</div></td>
        <td><del>${escHtml(it.original ?? it.orig ?? "")}</del>${it.replacement != null ? ` → <ins>${escHtml(it.replacement)}</ins>` : ""}</td>
        <td>${escHtml(it.explanation ?? it.message ?? "")}</td>
      </tr>
    `).join("");

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Editorial Review Report — ${escHtml(state.docTitle || "Document")}</title>
  <style>
    @page { margin: 1.8cm; }
    body { font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f1b16; background: #fbf7f0; margin: 0; padding: 28px; line-height: 1.55; }
    .sheet { max-width: 900px; margin: 0 auto; background: #fffdf9; border: 1px solid #e4d8c8; border-radius: 14px; padding: 28px 32px; }
    h1 { margin: 0 0 4px; font-size: 1.5rem; }
    .meta { color: #5e5449; font-size: 0.86rem; margin-bottom: 18px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { background: #fbf7f0; border: 1px solid #e4d8c8; border-radius: 10px; padding: 10px 12px; text-align: center; }
    .kpi strong { display: block; font-size: 1.25rem; color: #b45309; }
    .kpi span { font-size: 0.78rem; color: #5e5449; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 20px; }
    .box { border: 1px solid #e4d8c8; border-radius: 10px; padding: 14px; background: #fff; }
    .box h2 { margin: 0 0 10px; font-size: 0.96rem; }
    .ews-hist-svg { width: 100%; height: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.84rem; margin-top: 8px; }
    th, td { border: 1px solid #e4d8c8; padding: 8px 9px; text-align: left; vertical-align: top; }
    th { background: #f6efe5; font-weight: 700; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 0.74rem; font-weight: 700; text-transform: capitalize; }
    .cat-correctness { background: #fee2e2; color: #b91c1c; }
    .cat-clarity { background: #dbeafe; color: #1d4ed8; }
    .cat-engagement { background: #dcfce7; color: #15803d; }
    .cat-delivery { background: #f3e8ff; color: #7e22ce; }
    .cat-consistency { background: #fef3c7; color: #b45309; }
    .sub { font-size: 0.72rem; color: #78716c; margin-top: 2px; }
    del { color: #b91c1c; background: #fee2e2; padding: 0 3px; border-radius: 3px; }
    ins { color: #0f766e; background: #ccfbf1; padding: 0 3px; border-radius: 3px; text-decoration: none; font-weight: 600; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: none; padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <h1>Editorial Review Report: ${escHtml(state.docTitle || "Untitled Document")}</h1>
    <div class="meta">Generated by English Writing Studio · ${escHtml(nowStr)} · Goals: ${escHtml(state.goals?.domain || "academic")} / ${escHtml(state.goals?.formality || "formal")} / ${escHtml((state.goals?.variant || "us").toUpperCase())}</div>
    <div class="kpis">
      <div class="kpi"><strong>${a.score ?? 100} / 100</strong><span>Writing Quality Score</span></div>
      <div class="kpi"><strong>${m.words ?? 0}</strong><span>Words (${m.sentences ?? 0} sentences)</span></div>
      <div class="kpi"><strong>${m.fleschEase ?? 0}</strong><span>Flesch Ease (${escHtml(band.label)})</span></div>
      <div class="kpi"><strong>Gr. ${m.fkGrade ?? 0}</strong><span>Flesch–Kincaid Grade</span></div>
    </div>
    <div class="grid2">
      <div class="box">
        <h2>Sentence-Length Distribution</h2>
        ${histSvg}
      </div>
      <div class="box">
        <h2>Summary & Readability</h2>
        <p style="margin:0 0 6px;font-size:0.86rem"><strong>Reading Time:</strong> ${escHtml(formatSec(m.readingTimeSec))} · <strong>Speaking Time:</strong> ${escHtml(formatSec(m.speakingTimeSec))}</p>
        <p style="margin:0 0 6px;font-size:0.86rem"><strong>Average Sentence Length:</strong> ${m.avgSentLen ?? 0} words · <strong>Passive Voice:</strong> ${m.passivePct ?? 0}%</p>
        <p style="margin:0 0 6px;font-size:0.86rem"><strong>Detected Tone:</strong> ${escHtml((a.tones || []).join(", ") || "Neutral")}</p>
        <p style="margin:0 0 6px;font-size:0.86rem"><strong>Scientific Tokens Shielded:</strong> ${a.shieldedSpanCount ?? 0}</p>
        <p style="margin:0;font-size:0.86rem"><strong>Issues Breakdown:</strong> Correctness (${counts.correctness || 0}) · Clarity (${counts.clarity || 0}) · Engagement (${counts.engagement || 0}) · Delivery (${counts.delivery || 0}) · Consistency (${counts.consistency || 0})</p>
      </div>
    </div>
    <h2 style="font-size:1rem;margin:0 0 6px">Detailed Editorial Suggestions (${(a.issues || []).length})</h2>
    <table>
      <thead><tr><th>#</th><th>Category</th><th>Rule / Issue</th><th>Suggested Change</th><th>Explanation</th></tr></thead>
      <tbody>${rowsHtml || `<tr><td colspan="5" style="text-align:center;color:#0f766e">No remaining issues — manuscript looks clean!</td></tr>`}</tbody>
    </table>
  </div>
</body>
</html>`;
  }

  function exportEditorialReportHtml(state) {
    const html = buildEditorialReportHtmlDocument(state);
    const safeName = (state.docTitle || "document").replace(/[^\w\- ]+/g, "").trim() || "document";
    global.DOCX_ROUNDTRIP_ENGINE.triggerBlobDownload(
      new Blob([html], { type: "text/html;charset=utf-8" }),
      `${safeName}_editorial_report.html`
    );
    return html;
  }

  function printEditorialReportPdf(state) {
    const html = buildEditorialReportHtmlDocument(state);
    const win = window.open("", "_blank", "width=940,height=740");
    if (!win) return false;
    win.document.write(html);
    win.document.close();
    setTimeout(() => { win.focus(); win.print(); }, 350);
    return true;
  }

  function exportEditorialReportCsv(state) {
    const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const header = ["#", "Category", "Source", "Rule ID", "Title", "Original", "Suggestion", "Explanation"].map(q).join(",");
    const rows = ((state.analysis && state.analysis.issues) || []).map((it, idx) => [
      idx + 1,
      it.category || "",
      it.source === "languagetool" ? "LanguageTool" : "Local Engine",
      it.ruleId || "",
      it.title || "",
      it.original ?? it.orig ?? "",
      it.replacement != null ? it.replacement : "",
      it.explanation ?? it.message ?? ""
    ].map(q).join(","));
    const csv = "\uFEFF" + [header, ...rows].join("\r\n");
    const safeName = (state.docTitle || "document").replace(/[^\w\- ]+/g, "").trim() || "document";
    global.DOCX_ROUNDTRIP_ENGINE.triggerBlobDownload(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      `${safeName}_editorial_issues.csv`
    );
    return csv;
  }

  global.ENGLISH_PHASE2_TOOLS = {
    CURATED_THESAURUS,
    lookupSynonyms,
    loadAiSettings,
    saveAiSettings,
    runLocalDeterministicPolish,
    runByokRewrite,
    renderWordDiffHtml,
    getFleschBand,
    buildSentenceHistogramSvg,
    formatSec,
    buildEditorialReportHtmlDocument,
    exportEditorialReportHtml,
    printEditorialReportPdf,
    exportEditorialReportCsv
  };
})(typeof window !== "undefined" ? window : self);
