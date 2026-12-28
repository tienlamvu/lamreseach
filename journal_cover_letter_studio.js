// ============================================================================
// Pro AI Journal Finder — Publication-Grade Cover Letter Studio + Genuine .docx Export (v375)
// Features:
//   - Intelligent auto-fill from Mode 1 (Title/Abstract) OR Mode 2 (Full Manuscript Audit)
//   - 4 Publisher House-Style Presets (Nature/Science/Cell, APS, Wiley/ACS/RSC, Elsevier/Methods)
//   - Editable Structured Form + Live A4 Academic Letterhead Preview
//   - Auto-extracted 3-4 Scientific Novelty Highlights + Journal-Tailored Scope Justification
//   - 6 Toggleable Research Integrity & Editorial Declarations
//   - Suggested Reviewers (3-5 row table editor) + Optional Excluded Reviewers
//   - Genuine Microsoft Word (.docx) OOXML Export via `window.docx` (docx@8.5.0)
//     (1-inch margins, A4/Letter, Calibri/Times New Roman/Georgia, native bullets & Word table!)
// ============================================================================

(function (global) {
  "use strict";

  const STYLE_PRESETS = {
    nature_flagship: {
      label: "🌟 Nature / Science / Cell Flagship",
      short: "Flagship",
      hint: "Emphasizes conceptual breakthrough, broad interdisciplinary significance, and urgency."
    },
    aps_physics: {
      label: "⚛️ APS Physical Review (PRL / PRB / PRM)",
      short: "APS Physics",
      hint: "Highlights clear physical mechanism, PRL broad urgency vs. PRB/PRM depth, and quantitative rigor."
    },
    wiley_acs_rsc: {
      label: "🧪 Wiley Advanced / ACS / RSC Materials",
      short: "Materials / Chem",
      hint: "Spotlights materials innovation, quantitative performance benchmarks, and crisp novelty highlights."
    },
    elsevier_methods: {
      label: "💻 Elsevier / Computational & Methods",
      short: "Methods / Rigor",
      hint: "Focuses on methodological rigor, predictive modeling, reproducibility, and code/data availability."
    }
  };

  const DEFAULT_DECLARATIONS = [
    {
      key: "originality",
      label: "Originality & No Prior/Simultaneous Submission",
      checked: true,
      text: "We confirm that this manuscript is original, has not been published previously, and is not under consideration for publication elsewhere."
    },
    {
      key: "authorship",
      label: "All Authors Read & Approved Manuscript",
      checked: true,
      text: "All authors have actively contributed to this research, reviewed the final manuscript, and approved its submission."
    },
    {
      key: "coi",
      label: "No Conflict of Interest Disclosure",
      checked: true,
      text: "The authors declare no competing financial or non-financial interests related to this work."
    },
    {
      key: "data_code",
      label: "Data & Code Availability Statement",
      checked: true,
      text: "All computational/experimental datasets, crystal structures, and analysis scripts supporting the conclusions of this study are available from the corresponding author upon reasonable request or via the linked repository."
    },
    {
      key: "preprint",
      label: "Prior Preprint Disclosure (arXiv / ChemRxiv)",
      checked: false,
      text: "A preliminary preprint version of this manuscript has been posted on arXiv/ChemRxiv for community feedback; no peer-reviewed journal publication exists."
    },
    {
      key: "ethics_ai",
      label: "Research Ethics & AI-Tool Transparency",
      checked: false,
      text: "This research complies with institutional ethical guidelines, and all scientific data, analyses, and interpretations are solely the work and responsibility of the authors."
    }
  ];

  const CL_STATE = {
    journalId: null,
    preset: "wiley_acs_rsc",
    fontFamily: "Calibri",      // "Calibri" | "Times New Roman" | "Georgia"
    pageSize: "A4",             // "A4" | "LETTER"
    dateStr: "",
    // Letterhead & Author Metadata
    institution: "Sungkyunkwan University",
    department: "Department of Energy Science",
    address: "Suwon 16419, Republic of Korea",
    correspondingAuthor: "Vu Tien Lam",
    email: "lamvt.skku@gmail.com",
    orcid: "",
    authorsList: "",
    // Manuscript & Editorial Content
    manuscriptTitle: "",
    manuscriptType: "Original Research Article",
    manuscriptStatsLine: "",
    salutation: "",
    openingPitch: "",
    highlights: [],
    scopeJustification: "",
    declarations: DEFAULT_DECLARATIONS.map(d => ({ ...d })),
    customCoiNote: "",
    includeReviewers: true,
    reviewers: [
      { name: "", affiliation: "", email: "", rationale: "" },
      { name: "", affiliation: "", email: "", rationale: "" },
      { name: "", affiliation: "", email: "", rationale: "" }
    ],
    includeExcluded: false,
    excludedReviewersText: ""
  };
  global.JF_COVER_LETTER_STATE = CL_STATE;

  function _esc(s) {
    if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
    return String(s ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function _toast(msg, kind = "info") {
    if (typeof showToast === "function") showToast(msg, kind);
  }

  function _getCatalog() {
    return global.JOURNALS_CATALOG || global.JOURNAL_DATABASE || [];
  }

  function _findJournal(id) {
    const scored = global.FINDER_STATE?.allScoredJournals || [];
    return scored.find(j => j.id === id) || _getCatalog().find(j => j.id === id) || scored[0] || _getCatalog()[0] || null;
  }

  function _detectPresetForJournal(j) {
    if (!j) return "wiley_acs_rsc";
    const fam = j.styleFamily || "";
    if (fam === "nature_science" || j.publisher === "AAAS" || j.publisher === "Cell Press" || /nature/i.test(j.name)) {
      return "nature_flagship";
    }
    if (fam === "aps_physics" || j.publisher === "APS" || j.publisher === "AIP") {
      return "aps_physics";
    }
    if (fam === "computational_methods" || j.publisher === "Elsevier" || /comput|software|theory|method/i.test(j.name)) {
      return "elsevier_methods";
    }
    return "wiley_acs_rsc";
  }

  function _extractHighlightsFromContext(abstractTxt, rhetoric, fullAudit) {
    const bullets = [];
    const seen = new Set();
    const pushBullet = (s) => {
      const clean = String(s || "").replace(/\s+/g, " ").trim();
      if (clean.length < 24 || clean.length > 260) return;
      const key = clean.slice(0, 42).toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      bullets.push(clean);
    };

    if (rhetoric?.sentences?.length) {
      for (const s of rhetoric.sentences) {
        if (s.move === "results" || s.move === "impact" || s.move === "approach") {
          pushBullet(s.text);
        }
        if (bullets.length >= 4) break;
      }
    }
    if (bullets.length < 3 && abstractTxt) {
      const sents = abstractTxt.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length >= 28);
      // Prefer quantitative / finding sentences over background openers ("Because...", "However...", "Recently...")
      const findingSents = sents.filter(s => !/^(?:because|however|recently|two-dimensional|all-solid-state|electrical control|lead-free|realizing)\b/i.test(s));
      for (const s of [...findingSents, ...sents.slice(1)]) {
        pushBullet(s);
        if (bullets.length >= 4) break;
      }
    }
    if (!bullets.length) {
      pushBullet("Elucidates the underlying physical mechanism and quantitative structure–property relationships governing performance.");
      pushBullet("Provides reproducible computational/experimental benchmarks that guide rational design of next-generation materials.");
      pushBullet("Establishes clear design rules and experimentally verifiable signatures directly relevant to the journal's readership.");
    }
    return bullets.slice(0, 4);
  }

  function _composeOpeningAndScope(j, preset, title, abstractTxt, rhetoric, fullAudit, concepts) {
    const typeName = CL_STATE.manuscriptType || "Original Research Article";
    const gapSent = rhetoric?.sentences?.find(s => s.move === "gap")?.text || "";
    const resSent = rhetoric?.sentences?.find(s => s.move === "results")?.text || "";
    const impSent = rhetoric?.sentences?.find(s => s.move === "impact")?.text || "";

    let opening = `We are pleased to submit our ${typeName} entitled "${title || "[Manuscript Title]"}" for consideration for publication in ${j.name}.`;
    if (gapSent && resSent) {
      opening += ` ${gapSent} ${resSent}`;
    } else if (resSent) {
      opening += ` ${resSent}`;
    } else if (abstractTxt) {
      const firstTwo = abstractTxt.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
      if (firstTwo) opening += ` ${firstTwo}`;
    }

    const conceptNames = (concepts || []).map(c => c.name).slice(0, 3).join(", ");
    const citedMatchCnt = fullAudit?.citedDistribution?.countsByJournalId?.[j.id] ||
      global.FINDER_STATE?.citedDistribution?.countsByJournalId?.[j.id] || 0;
    const citedClause = citedMatchCnt >= 2
      ? ` Our work builds directly upon ongoing discussions in ${j.name}, reflected by ${citedMatchCnt} cited studies from your journal in our bibliography.`
      : "";
    const scopeLower = (j.scope || "").replace(/\.$/, "");

    let scope = "";
    if (preset === "nature_flagship") {
      scope = `Given the broad interdisciplinary impact, conceptual breakthrough, and quantitative rigor of these discoveries${conceptNames ? ` spanning ${conceptNames}` : ""}, we believe this work is ideally suited for the premier readership of ${j.name} (${j.publisher}). Specifically, our findings directly advance the journal's mission covering ${scopeLower.charAt(0).toLowerCase() + scopeLower.slice(1)}.${impSent ? " " + impSent : ""}${citedClause}`;
    } else if (preset === "aps_physics") {
      const isPrl = /physical review letters/i.test(j.name);
      scope = isPrl
        ? `This manuscript uncovers a clear, broadly relevant physical mechanism with immediate implications across ${conceptNames || "condensed matter and materials physics"}, meeting the urgency and cross-subfield impact criteria of ${j.name}.${citedClause} Our quantitative predictions provide concrete, experimentally testable observables for the broader physics community.`
        : `Through rigorous physical modeling and systematic mechanistic analysis${conceptNames ? ` in ${conceptNames}` : ""}, this study aligns directly with ${j.name}'s focus on ${scopeLower.charAt(0).toLowerCase() + scopeLower.slice(1)}.${citedClause}`;
    } else if (preset === "elsevier_methods") {
      scope = `Because this work combines methodological rigor, reproducible ${fullAudit?.modality || "computational/experimental"} protocols, and quantitative validation${conceptNames ? ` in ${conceptNames}` : ""}, it matches the core technical scope of ${j.name} (${scopeLower}).${citedClause} We anticipate strong utility for researchers developing and benchmarking functional materials.`;
    } else {
      scope = `Our study delivers quantitative materials innovation and mechanistic insight${conceptNames ? ` across ${conceptNames}` : ""} that speak directly to the core audience of ${j.name} (${j.publisher}), whose scope encompasses ${scopeLower.charAt(0).toLowerCase() + scopeLower.slice(1)}.${citedClause}`;
    }

    return { opening, scope };
  }

  function _populateStateForJournal(j, { preserveEdits = false } = {}) {
    const fs = global.FINDER_STATE || {};
    const fullAudit = fs.fullManuscriptAudit || null;
    const rhetoric = fs.rhetoric || null;
    const title = (document.getElementById("finder-title-input")?.value || fs.title || fullAudit?.title || "").trim();
    const abstractTxt = (document.getElementById("finder-abstract-input")?.value || fs.abstract || fullAudit?.abstract || "").trim();
    const typeMap = {
      research: "Original Research Article",
      letter: "Rapid Communication / Letter",
      review: "Review / Perspective Article",
      methods: "Methods & Computational Article"
    };

    CL_STATE.journalId = j.id;
    CL_STATE.preset = _detectPresetForJournal(j);
    CL_STATE.dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    CL_STATE.manuscriptTitle = title || "[Enter Manuscript Title]";
    CL_STATE.manuscriptType = typeMap[fs.articleType] || "Original Research Article";
    CL_STATE.salutation = `Dear Editor-in-Chief and Editorial Board of ${j.name},`;

    // Pull real author/affiliation/email from uploaded full manuscript when available!
    if (fullAudit) {
      if (fullAudit.correspondingAuthor) CL_STATE.correspondingAuthor = fullAudit.correspondingAuthor;
      if (fullAudit.correspondingEmail) CL_STATE.email = fullAudit.correspondingEmail;
      if (fullAudit.authorsText) {
        CL_STATE.authorsList = fullAudit.authorsText
          .replace(/(?<=[A-Za-z])[\d,\s*†‡§]+(?=[,;\s]|$)/g, "")
          .replace(/[\d*†‡§]+/g, "")
          .replace(/\s*,\s*,+/g, ", ")
          .replace(/[,;\s]+$/g, "")
          .replace(/\s+/g, " ")
          .trim();
      }
      if (fullAudit.primaryAffiliation) {
        const parts = fullAudit.primaryAffiliation.split(",").map(s => s.trim()).filter(Boolean);
        if (parts.length >= 3) {
          CL_STATE.department = parts[0];
          CL_STATE.institution = parts[1];
          CL_STATE.address = parts.slice(2).join(", ");
        } else if (parts.length >= 1) {
          CL_STATE.institution = parts[0];
          CL_STATE.address = parts.slice(1).join(", ");
        }
      }
      const statBits = [
        `${(fullAudit.bodyWords || fullAudit.totalWords).toLocaleString()} body words`,
        `${fullAudit.figureCount || 0} figure(s)`,
        `${fullAudit.tableCount || 0} table(s)`
      ];
      if (fullAudit.citedDistribution?.referenceCount) statBits.push(`${fullAudit.citedDistribution.referenceCount} references`);
      if (fullAudit.hasSupplementary) statBits.push("Supplementary Information included");
      CL_STATE.manuscriptStatsLine = statBits.join(" · ");
    } else {
      const absW = abstractTxt ? abstractTxt.split(/\s+/).filter(Boolean).length : 0;
      CL_STATE.manuscriptStatsLine = absW ? `Abstract: ${absW} words (Target limit: ${j.abstractWordLimit} words)` : "";
    }

    if (!preserveEdits || !CL_STATE.highlights.length) {
      CL_STATE.highlights = _extractHighlightsFromContext(abstractTxt, rhetoric, fullAudit);
    }
    const composed = _composeOpeningAndScope(j, CL_STATE.preset, CL_STATE.manuscriptTitle, abstractTxt, rhetoric, fullAudit, fs.detectedConcepts);
    CL_STATE.openingPitch = composed.opening;
    CL_STATE.scopeJustification = composed.scope;
  }

  // ---------- Public Open / Close / Mutators ----------

  function open(journalId = null) {
    const j = _findJournal(journalId);
    if (!j) {
      _toast("Select or analyze a journal first.", "warn");
      return;
    }
    _populateStateForJournal(j, { preserveEdits: false });
    renderStudioModal();
    document.getElementById("jf-cover-modal")?.classList.add("open");
  }

  function close() {
    document.getElementById("jf-cover-modal")?.classList.remove("open");
  }

  function changeJournal(journalId) {
    const j = _findJournal(journalId);
    if (!j) return;
    _populateStateForJournal(j, { preserveEdits: true });
    renderStudioModal();
  }

  function changePreset(presetKey) {
    const j = _findJournal(CL_STATE.journalId);
    if (!j || !STYLE_PRESETS[presetKey]) return;
    CL_STATE.preset = presetKey;
    const fs = global.FINDER_STATE || {};
    const absTxt = (document.getElementById("finder-abstract-input")?.value || fs.abstract || "").trim();
    const composed = _composeOpeningAndScope(j, presetKey, CL_STATE.manuscriptTitle, absTxt, fs.rhetoric, fs.fullManuscriptAudit, fs.detectedConcepts);
    CL_STATE.openingPitch = composed.opening;
    CL_STATE.scopeJustification = composed.scope;
    renderStudioModal();
  }

  function updateField(field, value) {
    CL_STATE[field] = value;
    renderLivePreviewOnly();
  }

  function updateHighlight(idx, value) {
    if (idx >= 0 && idx < CL_STATE.highlights.length) {
      CL_STATE.highlights[idx] = value;
      renderLivePreviewOnly();
    }
  }

  function addHighlight() {
    if (CL_STATE.highlights.length >= 6) return;
    CL_STATE.highlights.push("Key quantitative finding or methodological advance…");
    renderStudioModal();
  }

  function removeHighlight(idx) {
    CL_STATE.highlights.splice(idx, 1);
    renderStudioModal();
  }

  function toggleDeclaration(key, checked) {
    const d = CL_STATE.declarations.find(x => x.key === key);
    if (d) d.checked = Boolean(checked);
    renderLivePreviewOnly();
  }

  function updateReviewer(idx, col, value) {
    if (CL_STATE.reviewers[idx]) {
      CL_STATE.reviewers[idx][col] = value;
      renderLivePreviewOnly();
    }
  }

  function addReviewerRow() {
    if (CL_STATE.reviewers.length >= 5) return;
    CL_STATE.reviewers.push({ name: "", affiliation: "", email: "", rationale: "" });
    renderStudioModal();
  }

  function removeReviewerRow(idx) {
    if (CL_STATE.reviewers.length <= 1) return;
    CL_STATE.reviewers.splice(idx, 1);
    renderStudioModal();
  }

  // ---------- Plain-Text Assembly & Live A4 Document Preview ----------

  function _getActiveReviewers() {
    if (!CL_STATE.includeReviewers) return [];
    return CL_STATE.reviewers.filter(r => (r.name || "").trim() || (r.affiliation || "").trim() || (r.email || "").trim());
  }

  function _getActiveDeclarations() {
    return CL_STATE.declarations
      .filter(d => d.checked)
      .map(d => {
        if (d.key === "coi" && CL_STATE.customCoiNote.trim()) {
          return `Conflict of Interest Disclosure: ${CL_STATE.customCoiNote.trim()}`;
        }
        return d.text;
      });
  }

  function buildPlainTextLetter() {
    const j = _findJournal(CL_STATE.journalId);
    const lines = [];
    lines.push([CL_STATE.department, CL_STATE.institution].filter(Boolean).join(" | "));
    if (CL_STATE.address) lines.push(CL_STATE.address);
    lines.push(`Email: ${CL_STATE.email}${CL_STATE.orcid ? ` | ORCID: ${CL_STATE.orcid}` : ""}`);
    lines.push("----------------------------------------------------------------");
    lines.push(CL_STATE.dateStr);
    lines.push("");
    lines.push(`Editor-in-Chief, ${j?.name || "Target Journal"}`);
    if (j?.publisher) lines.push(j.publisher);
    lines.push("");
    lines.push(`Re: Submission of ${CL_STATE.manuscriptType} — "${CL_STATE.manuscriptTitle}"`);
    if (CL_STATE.manuscriptStatsLine) lines.push(`Manuscript Overview: ${CL_STATE.manuscriptStatsLine}`);
    lines.push("");
    lines.push(CL_STATE.salutation);
    lines.push("");
    lines.push(CL_STATE.openingPitch);
    lines.push("");
    const activeBullets = CL_STATE.highlights.map(h => h.trim()).filter(Boolean);
    if (activeBullets.length) {
      lines.push("Key Highlights of This Work:");
      activeBullets.forEach(b => lines.push(`  • ${b}`));
      lines.push("");
    }
    lines.push(CL_STATE.scopeJustification);
    lines.push("");
    const decls = _getActiveDeclarations();
    if (decls.length) {
      lines.push(decls.join(" "));
      lines.push("");
    }
    const revs = _getActiveReviewers();
    if (revs.length) {
      lines.push("Suggested Independent Reviewers:");
      revs.forEach((r, i) => {
        lines.push(`  ${i + 1}. ${r.name || "Reviewer"} (${r.affiliation || "Institution"}) — ${r.email || "email"}${r.rationale ? ` | Expertise: ${r.rationale}` : ""}`);
      });
      lines.push("");
    }
    if (CL_STATE.includeExcluded && CL_STATE.excludedReviewersText.trim()) {
      lines.push(`Excluded Reviewers (Conflict of Interest): ${CL_STATE.excludedReviewersText.trim()}`);
      lines.push("");
    }
    lines.push("Thank you for your time and editorial consideration. We look forward to your response.");
    lines.push("");
    lines.push("Sincerely,");
    lines.push("");
    lines.push(CL_STATE.correspondingAuthor);
    if (CL_STATE.authorsList) lines.push(`On behalf of all authors: ${CL_STATE.authorsList}`);
    lines.push(`${CL_STATE.department}, ${CL_STATE.institution}`);
    if (CL_STATE.address) lines.push(CL_STATE.address);
    lines.push(`Email: ${CL_STATE.email}`);
    return lines.join("\n");
  }

  function _buildPreviewHtml() {
    const j = _findJournal(CL_STATE.journalId);
    const fontCss = CL_STATE.fontFamily === "Times New Roman"
      ? '"Times New Roman", Times, serif'
      : (CL_STATE.fontFamily === "Georgia" ? 'Georgia, "Times New Roman", serif' : 'Calibri, "Segoe UI", Arial, sans-serif');
    const activeBullets = CL_STATE.highlights.map(h => h.trim()).filter(Boolean);
    const decls = _getActiveDeclarations();
    const revs = _getActiveReviewers();

    return `
      <div class="jf-a4-sheet" style="font-family:${fontCss};">
        <div class="jf-a4-letterhead">
          <div style="font-weight:800; font-size:13.5px; color:#7c2d12;">${_esc(CL_STATE.institution || "University / Research Institute")}</div>
          <div style="font-size:11.5px; color:#475569;">${_esc(CL_STATE.department)}${CL_STATE.address ? ` · ${_esc(CL_STATE.address)}` : ""}</div>
          <div style="font-size:11px; color:#64748b;">${_esc(CL_STATE.email)}${CL_STATE.orcid ? ` · ORCID: ${_esc(CL_STATE.orcid)}` : ""}</div>
        </div>

        <div style="text-align:right; font-size:11.8px; color:#334155; margin:12px 0 10px;">${_esc(CL_STATE.dateStr)}</div>

        <div style="font-size:12px; color:#1e293b; margin-bottom:10px; line-height:1.45;">
          <strong>Editor-in-Chief and Editorial Board</strong><br/>
          <em>${_esc(j?.name || "Target Journal")}</em>${j?.publisher ? ` (${_esc(j.publisher)})` : ""}
        </div>

        <div style="font-size:12.2px; font-weight:700; color:#0f172a; margin-bottom:10px; padding:6px 9px; background:#fbf8f3; border-left:3px solid #9a4412;">
          Re: Submission of ${_esc(CL_STATE.manuscriptType)} — “${_esc(CL_STATE.manuscriptTitle)}”
          ${CL_STATE.manuscriptStatsLine ? `<div style="font-size:10.8px; font-weight:500; color:#64748b; margin-top:2px;">${_esc(CL_STATE.manuscriptStatsLine)}</div>` : ""}
        </div>

        <p class="jf-a4-p">${_esc(CL_STATE.salutation)}</p>
        <p class="jf-a4-p jf-a4-just">${_esc(CL_STATE.openingPitch)}</p>

        ${activeBullets.length ? `
          <div style="font-weight:700; font-size:12px; color:#1e293b; margin:8px 0 4px;">Key Highlights of This Manuscript:</div>
          <ul class="jf-a4-ul">
            ${activeBullets.map(b => `<li>${_esc(b)}</li>`).join("")}
          </ul>
        ` : ""}

        <p class="jf-a4-p jf-a4-just">${_esc(CL_STATE.scopeJustification)}</p>

        ${decls.length ? `<p class="jf-a4-p jf-a4-just">${_esc(decls.join(" "))}</p>` : ""}

        ${revs.length ? `
          <div style="font-weight:700; font-size:11.8px; color:#1e293b; margin:10px 0 4px;">Suggested Independent Reviewers:</div>
          <table class="jf-a4-table">
            <thead><tr><th>Name</th><th>Affiliation</th><th>Email</th><th>Relevance / Expertise</th></tr></thead>
            <tbody>
              ${revs.map(r => `
                <tr>
                  <td>${_esc(r.name || "—")}</td>
                  <td>${_esc(r.affiliation || "—")}</td>
                  <td>${_esc(r.email || "—")}</td>
                  <td>${_esc(r.rationale || "—")}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        ` : ""}

        ${CL_STATE.includeExcluded && CL_STATE.excludedReviewersText.trim() ? `
          <p class="jf-a4-p" style="font-size:11.5px;"><strong>Excluded Reviewers (Potential Conflict of Interest):</strong> ${_esc(CL_STATE.excludedReviewersText.trim())}</p>
        ` : ""}

        <p class="jf-a4-p">Thank you very much for your time and editorial consideration. We look forward to hearing from you.</p>

        <div style="margin-top:14px; font-size:12px; line-height:1.45;">
          <div>Sincerely,</div>
          <div style="margin-top:16px; font-weight:800; color:#0f172a;">${_esc(CL_STATE.correspondingAuthor)}</div>
          ${CL_STATE.authorsList ? `<div style="font-size:11px; color:#475569;">On behalf of all co-authors: ${_esc(CL_STATE.authorsList)}</div>` : ""}
          <div style="font-size:11.4px; color:#334155;">${_esc(CL_STATE.department)}${CL_STATE.institution ? `, ${_esc(CL_STATE.institution)}` : ""}</div>
          ${CL_STATE.address ? `<div style="font-size:11.2px; color:#475569;">${_esc(CL_STATE.address)}</div>` : ""}
          <div style="font-size:11.2px; color:#475569;">Email: ${_esc(CL_STATE.email)}${CL_STATE.orcid ? ` · ORCID: ${_esc(CL_STATE.orcid)}` : ""}</div>
        </div>
      </div>
    `;
  }

  function renderLivePreviewOnly() {
    const host = document.getElementById("jf-cl-preview-host");
    if (host) host.innerHTML = _buildPreviewHtml();
    const meta = document.getElementById("jf-cl-preview-meta");
    if (meta) meta.textContent = `📄 Live Publication-Ready Document Preview (${CL_STATE.pageSize} · ${CL_STATE.fontFamily})`;
  }

  // ---------- Render Complete Structured Studio Modal ----------

  function renderStudioModal() {
    const body = document.getElementById("jf-cover-modal-body");
    const j = _findJournal(CL_STATE.journalId);
    if (!body || !j) return;

    const fs = global.FINDER_STATE || {};
    const topChoices = [
      ...(fs.shortlist || []).map(it => _findJournal(it.id)).filter(Boolean),
      ...(fs.filteredJournals || []).slice(0, 18),
      ..._getCatalog().slice(0, 10)
    ];
    const seen = new Set();
    const opts = [];
    seen.add(j.id); opts.push(j);
    for (const c of topChoices) { if (c && !seen.has(c.id)) { seen.add(c.id); opts.push(c); } }

    const curAbsWords = (document.getElementById("finder-abstract-input")?.value || fs.abstract || "").trim().split(/\s+/).filter(Boolean).length;
    const withinAbs = curAbsWords === 0 || curAbsWords <= (j.abstractWordLimit || 250);
    const fullAudit = fs.fullManuscriptAudit || null;
    const bodyW = fullAudit?.bodyWords || 0;
    const withinBody = bodyW === 0 || bodyW <= (j.manuscriptWordLimit || 12000);
    const theoryRisk = Boolean((fullAudit?.isPureTheory || fs.rhetoric?.isPureTheory) && j.theoryPolicy === "Requires Experimental Validation");

    body.innerHTML = `
      <!-- Top Selector & Export Bar -->
      <div class="jf-cl-toolbar">
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; flex:1;">
          <div style="min-width:220px; flex:1;">
            <label class="jf-cl-lbl">Target Journal</label>
            <select class="jf-field-input" onchange="JournalCoverLetterStudio.changeJournal(this.value)">
              ${opts.map(o => `<option value="${_esc(o.id)}" ${o.id === j.id ? "selected" : ""}>${_esc(o.name)} (${_esc(o.publisher)} · IF ${o.impactFactor})</option>`).join("")}
            </select>
          </div>
          <div style="min-width:210px;">
            <label class="jf-cl-lbl">Publisher House-Style Preset</label>
            <select class="jf-field-input" onchange="JournalCoverLetterStudio.changePreset(this.value)">
              ${Object.entries(STYLE_PRESETS).map(([k, v]) => `<option value="${k}" ${CL_STATE.preset === k ? "selected" : ""}>${_esc(v.label)}</option>`).join("")}
            </select>
          </div>
          <div style="width:158px;">
            <label class="jf-cl-lbl">Word Font</label>
            <select class="jf-field-input" onchange="JournalCoverLetterStudio.updateField('fontFamily', this.value)">
              <option value="Calibri" ${CL_STATE.fontFamily === "Calibri" ? "selected" : ""}>Calibri</option>
              <option value="Times New Roman" ${CL_STATE.fontFamily === "Times New Roman" ? "selected" : ""}>Times New Roman</option>
              <option value="Georgia" ${CL_STATE.fontFamily === "Georgia" ? "selected" : ""}>Georgia</option>
            </select>
          </div>
          <div style="width:105px;">
            <label class="jf-cl-lbl">Page Size</label>
            <select class="jf-field-input" onchange="JournalCoverLetterStudio.updateField('pageSize', this.value)">
              <option value="A4" ${CL_STATE.pageSize === "A4" ? "selected" : ""}>A4</option>
              <option value="LETTER" ${CL_STATE.pageSize === "LETTER" ? "selected" : ""}>US Letter</option>
            </select>
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:flex-end;">
          <a href="${_esc(j.submissionGuidelinesUrl || j.url)}" target="_blank" rel="noopener noreferrer" class="jf-guidelines-link" style="padding:5px 10px;">📋 Guidelines ↗</a>
          <button type="button" class="btn btn-outline btn-sm" onclick="JournalCoverLetterStudio.copyText()">📋 Copy Text</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="JournalCoverLetterStudio.printPdf()">🖨️ Print / PDF</button>
          <button type="button" class="btn btn-primary btn-sm" id="jf-btn-export-docx" onclick="JournalCoverLetterStudio.exportDocx()" style="font-weight:800;">
            📄 Export Word (.docx)
          </button>
        </div>
      </div>

      <!-- Submission Readiness Strip -->
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; padding:8px 10px; background:#fbf8f3; border:1px solid var(--border-color); border-radius:8px; font-size:11.4px;">
        <span class="jf-meta-pill ${withinAbs ? "is-diamond" : ""}" style="${withinAbs ? "" : "background:#fef2f2; color:#b91c1c; border-color:#fecaca;"}">
          ${withinAbs ? `✅ Abstract: ${curAbsWords || "—"}/${j.abstractWordLimit}w` : `⚠️ Trim Abstract: ${curAbsWords}/${j.abstractWordLimit}w`}
        </span>
        ${bodyW > 0 ? `<span class="jf-meta-pill ${withinBody ? "is-diamond" : ""}" style="${withinBody ? "" : "background:#fef2f2; color:#b91c1c; border-color:#fecaca;"}">${withinBody ? `✅ Length: ${bodyW.toLocaleString()}/${(j.manuscriptWordLimit || 12000).toLocaleString()}w` : `⚠️ Trim ~${(bodyW - j.manuscriptWordLimit).toLocaleString()}w for limit`}</span>` : ""}
        <span class="jf-meta-pill ${theoryRisk ? "" : "is-q"}" style="${theoryRisk ? "background:#fef2f2; color:#b91c1c; border-color:#fecaca;" : ""}">
          ${theoryRisk ? "🚨 Pure-Theory Risk: Journal expects experiment" : `✓ Theory Policy: ${j.theoryPolicy}`}
        </span>
        <span class="jf-meta-pill">💰 ${_esc(j.oaType)} · ${j.apcUsd ? `$${j.apcUsd.toLocaleString()} APC` : "$0 mandatory"}</span>
        <span class="jf-meta-pill">⏱️ ~${j.firstDecisionDays}d to 1st decision</span>
      </div>

      <!-- Dual-Pane Studio: Structured Editor (Left) + Live A4 Document Preview (Right) -->
      <div class="jf-cl-split">
        <div class="jf-cl-editor">
          <!-- 1. Letterhead & Corresponding Author -->
          <div class="jf-cl-sec">
            <div class="jf-cl-sec-title">1. Sender Letterhead &amp; Corresponding Author</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:7px; margin-bottom:7px;">
              <div><label class="jf-cl-lbl">Corresponding Author</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.correspondingAuthor)}" oninput="JournalCoverLetterStudio.updateField('correspondingAuthor', this.value)" /></div>
              <div><label class="jf-cl-lbl">Email</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.email)}" oninput="JournalCoverLetterStudio.updateField('email', this.value)" /></div>
              <div><label class="jf-cl-lbl">Institution</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.institution)}" oninput="JournalCoverLetterStudio.updateField('institution', this.value)" /></div>
              <div><label class="jf-cl-lbl">Department</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.department)}" oninput="JournalCoverLetterStudio.updateField('department', this.value)" /></div>
              <div><label class="jf-cl-lbl">Address</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.address)}" oninput="JournalCoverLetterStudio.updateField('address', this.value)" /></div>
              <div><label class="jf-cl-lbl">ORCID (optional)</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.orcid)}" placeholder="0000-0002-XXXX-XXXX" oninput="JournalCoverLetterStudio.updateField('orcid', this.value)" /></div>
            </div>
            <div><label class="jf-cl-lbl">Full Author List (optional)</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.authorsList)}" placeholder="e.g. Vu Tien Lam, Seong Chu Lim" oninput="JournalCoverLetterStudio.updateField('authorsList', this.value)" /></div>
          </div>

          <!-- 2. Subject, Opening & Novelty Pitch -->
          <div class="jf-cl-sec">
            <div class="jf-cl-sec-title">2. Manuscript Subject &amp; Opening Pitch</div>
            <div style="display:grid; grid-template-columns:2fr 1fr; gap:7px; margin-bottom:7px;">
              <div><label class="jf-cl-lbl">Manuscript Title</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.manuscriptTitle)}" oninput="JournalCoverLetterStudio.updateField('manuscriptTitle', this.value)" /></div>
              <div><label class="jf-cl-lbl">Manuscript Type</label><input type="text" class="jf-field-input" value="${_esc(CL_STATE.manuscriptType)}" oninput="JournalCoverLetterStudio.updateField('manuscriptType', this.value)" /></div>
            </div>
            <div style="margin-bottom:7px;"><label class="jf-cl-lbl">Opening &amp; Core Finding Paragraph</label><textarea rows="3" class="jf-field-input" oninput="JournalCoverLetterStudio.updateField('openingPitch', this.value)">${_esc(CL_STATE.openingPitch)}</textarea></div>
          </div>

          <!-- 3. Key Scientific Highlights -->
          <div class="jf-cl-sec">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <div class="jf-cl-sec-title" style="margin:0;">3. Key Scientific Highlights (Native Word Bullets)</div>
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11px;" onclick="JournalCoverLetterStudio.addHighlight()">+ Add Bullet</button>
            </div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              ${CL_STATE.highlights.map((h, idx) => `
                <div style="display:flex; gap:5px; align-items:center;">
                  <input type="text" class="jf-field-input" value="${_esc(h)}" oninput="JournalCoverLetterStudio.updateHighlight(${idx}, this.value)" />
                  <button type="button" class="plag-excl-btn" style="padding:3px 6px;" onclick="JournalCoverLetterStudio.removeHighlight(${idx})" title="Remove">✕</button>
                </div>
              `).join("")}
            </div>
          </div>

          <!-- 4. Journal-Specific Scope Justification -->
          <div class="jf-cl-sec">
            <div class="jf-cl-sec-title">4. Why This Fits ${_esc(j.name)}</div>
            <textarea rows="3" class="jf-field-input" oninput="JournalCoverLetterStudio.updateField('scopeJustification', this.value)">${_esc(CL_STATE.scopeJustification)}</textarea>
          </div>

          <!-- 5. Mandatory Research Integrity & Editorial Declarations -->
          <div class="jf-cl-sec">
            <div class="jf-cl-sec-title">5. Research Integrity &amp; Editorial Declarations</div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              ${CL_STATE.declarations.map(d => `
                <label style="display:flex; align-items:flex-start; gap:7px; font-size:11.6px; color:var(--text-main); cursor:pointer;">
                  <input type="checkbox" ${d.checked ? "checked" : ""} style="margin-top:2px; accent-color:var(--primary);" onchange="JournalCoverLetterStudio.toggleDeclaration('${d.key}', this.checked)" />
                  <span><strong>${_esc(d.label)}</strong></span>
                </label>
              `).join("")}
            </div>
            <input type="text" class="jf-field-input" style="margin-top:6px; font-size:11.5px;" value="${_esc(CL_STATE.customCoiNote)}" placeholder="Optional custom Conflict of Interest disclosure (leave blank for standard no-COI statement)" oninput="JournalCoverLetterStudio.updateField('customCoiNote', this.value)" />
          </div>

          <!-- 6. Suggested & Excluded Reviewers -->
          <div class="jf-cl-sec">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
              <label style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:800; color:var(--primary-deep); cursor:pointer;">
                <input type="checkbox" ${CL_STATE.includeReviewers ? "checked" : ""} style="accent-color:var(--primary);" onchange="JournalCoverLetterStudio.updateField('includeReviewers', this.checked)" />
                6. Suggested Independent Reviewers (Native Word Table)
              </label>
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11px;" onclick="JournalCoverLetterStudio.addReviewerRow()">+ Row</button>
            </div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              ${CL_STATE.reviewers.map((r, idx) => `
                <div style="display:grid; grid-template-columns:1.1fr 1.1fr 1.1fr 1.2fr auto; gap:4px; align-items:center;">
                  <input type="text" class="jf-field-input" style="font-size:11.2px; padding:4px 6px;" placeholder="Prof. Name" value="${_esc(r.name)}" oninput="JournalCoverLetterStudio.updateReviewer(${idx}, 'name', this.value)" />
                  <input type="text" class="jf-field-input" style="font-size:11.2px; padding:4px 6px;" placeholder="University" value="${_esc(r.affiliation)}" oninput="JournalCoverLetterStudio.updateReviewer(${idx}, 'affiliation', this.value)" />
                  <input type="text" class="jf-field-input" style="font-size:11.2px; padding:4px 6px;" placeholder="email@univ.edu" value="${_esc(r.email)}" oninput="JournalCoverLetterStudio.updateReviewer(${idx}, 'email', this.value)" />
                  <input type="text" class="jf-field-input" style="font-size:11.2px; padding:4px 6px;" placeholder="Expertise" value="${_esc(r.rationale)}" oninput="JournalCoverLetterStudio.updateReviewer(${idx}, 'rationale', this.value)" />
                  <button type="button" class="plag-excl-btn" style="padding:2px 5px;" onclick="JournalCoverLetterStudio.removeReviewerRow(${idx})" title="Remove">✕</button>
                </div>
              `).join("")}
            </div>
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:11.5px; font-weight:700; color:var(--text-secondary); margin-top:8px; cursor:pointer;">
              <input type="checkbox" ${CL_STATE.includeExcluded ? "checked" : ""} style="accent-color:var(--primary);" onchange="JournalCoverLetterStudio.updateField('includeExcluded', this.checked)" />
              Include Optional Excluded Reviewers Note
            </label>
            <input type="text" class="jf-field-input" style="margin-top:4px; font-size:11.5px;" value="${_esc(CL_STATE.excludedReviewersText)}" placeholder="e.g. Dr. X (Institution) — direct competing study" oninput="JournalCoverLetterStudio.updateField('excludedReviewersText', this.value)" />
          </div>
        </div>

        <!-- Right: Live A4 Academic Letterhead Preview -->
        <div class="jf-cl-preview-col">
          <div style="font-size:11.5px; font-weight:700; color:var(--text-secondary); margin-bottom:6px; display:flex; justify-content:space-between;">
            <span id="jf-cl-preview-meta">📄 Live Publication-Ready Document Preview (${_esc(CL_STATE.pageSize)} · ${_esc(CL_STATE.fontFamily)})</span>
            <span style="color:#15803d;">Genuine OOXML .docx</span>
          </div>
          <div id="jf-cl-preview-host">${_buildPreviewHtml()}</div>
        </div>
      </div>
    `;
  }

  // ---------- Genuine OOXML Microsoft Word (.docx) Generator via `window.docx` ----------

  async function _ensureDocxLibrary() {
    if (global.docx && global.docx.Document && global.docx.Packer) return global.docx;
    // Dynamic fallback load if head script hasn't finished yet
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js";
      s.onload = () => resolve();
      s.onerror = () => {
        const s2 = document.createElement("script");
        s2.src = "https://unpkg.com/docx@8.5.0/build/index.umd.js";
        s2.onload = () => resolve();
        s2.onerror = () => reject(new Error("Could not load docx library from CDN."));
        document.head.appendChild(s2);
      };
      document.head.appendChild(s);
    });
    if (!global.docx || !global.docx.Document || !global.docx.Packer) {
      throw new Error("docx library loaded without Document/Packer exports.");
    }
    return global.docx;
  }

  async function buildCoverLetterDocxBlob() {
    const D = await _ensureDocxLibrary();
    const j = _findJournal(CL_STATE.journalId);
    const font = CL_STATE.fontFamily || "Calibri";
    const isA4 = CL_STATE.pageSize !== "LETTER";
    // A4 = 11906 x 16838 twips; US Letter = 12240 x 15840 twips; 1 inch = 1440 twips
    const pageSizeObj = isA4 ? { width: 11906, height: 16838 } : { width: 12240, height: 15840 };

    const bodySpacing = { after: 140, line: 276 }; // 1.15 line spacing (240 * 1.15 = 276)
    const run = (text, opts = {}) => new D.TextRun({ text: String(text || ""), font, size: 22, color: "1E293B", ...opts });

    const children = [];

    // 1. Academic Letterhead Block with subtle bottom rule
    children.push(
      new D.Paragraph({
        spacing: { after: 40 },
        children: [run(CL_STATE.institution || "Academic Research Institution", { bold: true, size: 26, color: "7C2D12" })]
      }),
      new D.Paragraph({
        spacing: { after: 30 },
        children: [run([CL_STATE.department, CL_STATE.address].filter(Boolean).join("  |  "), { size: 20, color: "475569" })]
      }),
      new D.Paragraph({
        spacing: { after: 220 },
        border: { bottom: { color: "B45309", space: 6, style: D.BorderStyle.SINGLE, size: 12 } },
        children: [run(`Email: ${CL_STATE.email}${CL_STATE.orcid ? `  |  ORCID: ${CL_STATE.orcid}` : ""}`, { size: 19, color: "64748B" })]
      })
    );

    // 2. Right-aligned Date
    children.push(
      new D.Paragraph({
        alignment: D.AlignmentType.RIGHT,
        spacing: { after: 180 },
        children: [run(CL_STATE.dateStr, { size: 21, color: "334155" })]
      })
    );

    // 3. Recipient Block
    children.push(
      new D.Paragraph({
        spacing: { after: 40 },
        children: [run("Editor-in-Chief and Editorial Board", { bold: true, size: 22 })]
      }),
      new D.Paragraph({
        spacing: { after: 180 },
        children: [
          run(j?.name || "Target Journal", { italics: true, size: 22 }),
          run(j?.publisher ? ` (${j.publisher})` : "", { size: 22, color: "475569" })
        ]
      })
    );

    // 4. Subject / Reference Line
    children.push(
      new D.Paragraph({
        spacing: { after: CL_STATE.manuscriptStatsLine ? 60 : 180 },
        children: [
          run(`Re: Submission of ${CL_STATE.manuscriptType} — `, { bold: true, size: 22, color: "0F172A" }),
          run(`“${CL_STATE.manuscriptTitle}”`, { bold: true, size: 22, color: "7C2D12" })
        ]
      })
    );
    if (CL_STATE.manuscriptStatsLine) {
      children.push(
        new D.Paragraph({
          spacing: { after: 180 },
          children: [run(`Manuscript Details: ${CL_STATE.manuscriptStatsLine}`, { italics: true, size: 19, color: "64748B" })]
        })
      );
    }

    // 5. Salutation & Opening Pitch
    children.push(
      new D.Paragraph({ spacing: { after: 140 }, children: [run(CL_STATE.salutation)] }),
      new D.Paragraph({ alignment: D.AlignmentType.JUSTIFIED, spacing: bodySpacing, children: [run(CL_STATE.openingPitch)] })
    );

    // 6. Native Word Bullet List — Key Scientific Highlights
    const activeBullets = CL_STATE.highlights.map(h => h.trim()).filter(Boolean);
    if (activeBullets.length) {
      children.push(
        new D.Paragraph({
          spacing: { before: 80, after: 80 },
          children: [run("Key Highlights of This Manuscript:", { bold: true, color: "0F172A" })]
        })
      );
      for (const b of activeBullets) {
        children.push(
          new D.Paragraph({
            bullet: { level: 0 },
            alignment: D.AlignmentType.JUSTIFIED,
            spacing: { after: 70, line: 264 },
            children: [run(b, { size: 21 })]
          })
        );
      }
    }

    // 7. Journal-Specific Scope Justification
    children.push(
      new D.Paragraph({
        alignment: D.AlignmentType.JUSTIFIED,
        spacing: { before: 100, after: 140, line: 276 },
        children: [run(CL_STATE.scopeJustification)]
      })
    );

    // 8. Research Integrity & Editorial Declarations
    const decls = _getActiveDeclarations();
    if (decls.length) {
      children.push(
        new D.Paragraph({
          alignment: D.AlignmentType.JUSTIFIED,
          spacing: bodySpacing,
          children: [run(decls.join(" "))]
        })
      );
    }

    // 9. Suggested Independent Reviewers (Clean Native Bordered Word Table)
    const revs = _getActiveReviewers();
    if (revs.length) {
      children.push(
        new D.Paragraph({
          spacing: { before: 100, after: 80 },
          children: [run("Suggested Independent Reviewers:", { bold: true, color: "0F172A" })]
        })
      );
      const cellBorders = {
        top: { style: D.BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
        bottom: { style: D.BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
        left: { style: D.BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
        right: { style: D.BorderStyle.SINGLE, size: 4, color: "CBD5E1" }
      };
      const mkCell = (txt, isHdr = false, widthPct = 25) => new D.TableCell({
        width: { size: widthPct, type: D.WidthType.PERCENTAGE },
        borders: cellBorders,
        shading: isHdr ? { fill: "FBF8F3" } : undefined,
        margins: { top: 80, bottom: 80, left: 100, right: 100 },
        children: [new D.Paragraph({ children: [run(txt || "—", { bold: isHdr, size: 19, color: isHdr ? "7C2D12" : "1E293B" })] })]
      });

      const tableRows = [
        new D.TableRow({
          tableHeader: true,
          children: [
            mkCell("Name", true, 22),
            mkCell("Affiliation", true, 26),
            mkCell("Email", true, 24),
            mkCell("Expertise / Relevance", true, 28)
          ]
        }),
        ...revs.map(r => new D.TableRow({
          children: [
            mkCell(r.name, false, 22),
            mkCell(r.affiliation, false, 26),
            mkCell(r.email, false, 24),
            mkCell(r.rationale, false, 28)
          ]
        }))
      ];

      children.push(
        new D.Table({
          width: { size: 100, type: D.WidthType.PERCENTAGE },
          rows: tableRows
        })
      );
      children.push(new D.Paragraph({ spacing: { after: 100 }, children: [] }));
    }

    // 10. Optional Excluded Reviewers
    if (CL_STATE.includeExcluded && CL_STATE.excludedReviewersText.trim()) {
      children.push(
        new D.Paragraph({
          alignment: D.AlignmentType.JUSTIFIED,
          spacing: bodySpacing,
          children: [
            run("Excluded Reviewers (Potential Conflict of Interest): ", { bold: true, size: 21 }),
            run(CL_STATE.excludedReviewersText.trim(), { size: 21 })
          ]
        })
      );
    }

    // 11. Closing & Formal Signature Block
    children.push(
      new D.Paragraph({
        spacing: { before: 80, after: 180, line: 276 },
        children: [run("Thank you very much for your time and editorial consideration. We look forward to your evaluation.")]
      }),
      new D.Paragraph({ spacing: { after: 280 }, children: [run("Sincerely,")] }),
      new D.Paragraph({ spacing: { after: 40 }, children: [run(CL_STATE.correspondingAuthor, { bold: true, size: 22, color: "0F172A" })] })
    );
    if (CL_STATE.authorsList) {
      children.push(new D.Paragraph({ spacing: { after: 30 }, children: [run(`On behalf of all authors: ${CL_STATE.authorsList}`, { italics: true, size: 20, color: "475569" })] }));
    }
    children.push(
      new D.Paragraph({ spacing: { after: 30 }, children: [run([CL_STATE.department, CL_STATE.institution].filter(Boolean).join(", "), { size: 20, color: "334155" })] })
    );
    if (CL_STATE.address) {
      children.push(new D.Paragraph({ spacing: { after: 30 }, children: [run(CL_STATE.address, { size: 20, color: "475569" })] }));
    }
    children.push(
      new D.Paragraph({ spacing: { after: 0 }, children: [run(`Email: ${CL_STATE.email}${CL_STATE.orcid ? `  |  ORCID: ${CL_STATE.orcid}` : ""}`, { size: 20, color: "475569" })] })
    );

    const doc = new D.Document({
      creator: CL_STATE.correspondingAuthor || "Academic Author",
      title: `Cover Letter — ${j?.name || "Journal Submission"}`,
      description: `Publication-ready cover letter for ${CL_STATE.manuscriptTitle}`,
      sections: [{
        properties: {
          page: {
            size: pageSizeObj,
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }
          }
        },
        children
      }]
    });

    return await D.Packer.toBlob(doc);
  }

  async function exportDocx() {
    const btn = document.getElementById("jf-btn-export-docx");
    const origTxt = btn ? btn.textContent : "";
    try {
      if (btn) { btn.disabled = true; btn.textContent = "⏳ Building .docx…"; }
      const blob = await buildCoverLetterDocxBlob();
      const j = _findJournal(CL_STATE.journalId);
      const safeJournal = String(j?.name || "Journal").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
      const yyyymmdd = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const filename = `Cover_Letter_${safeJournal}_${yyyymmdd}.docx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1800);
      _toast(`✅ Exported genuine Microsoft Word file: ${filename} (${(blob.size / 1024).toFixed(1)} KB)`, "success");
      return { ok: true, filename, sizeBytes: blob.size };
    } catch (err) {
      console.error("[CoverLetterDocx]", err);
      _toast(`Could not generate .docx: ${err.message}`, "error");
      return { ok: false, error: err.message };
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = origTxt || "📄 Export Word (.docx)"; }
    }
  }

  function copyText() {
    const txt = buildPlainTextLetter();
    navigator.clipboard?.writeText(txt).then(() => {
      _toast("📋 Cover letter copied to clipboard!", "success");
    }).catch(() => {
      const ta = document.createElement("textarea");
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      _toast("📋 Cover letter copied!", "success");
    });
  }

  function printPdf() {
    const win = window.open("", "_blank");
    if (!win) {
      _toast("Please allow pop-ups to Print / Save PDF.", "warn");
      return;
    }
    const j = _findJournal(CL_STATE.journalId);
    win.document.open();
    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Cover Letter — ${_esc(j?.name || "")}</title>
      <style>
        body { margin: 0; padding: 20px; background: #fff; color: #0f172a; }
        .jf-a4-sheet { max-width: 740px; margin: 0 auto; padding: 28px 34px; }
        .jf-a4-letterhead { border-bottom: 2px solid #b45309; padding-bottom: 8px; }
        .jf-a4-p { font-size: 12.2px; line-height: 1.62; margin: 0 0 10px; }
        .jf-a4-just { text-align: justify; }
        .jf-a4-ul { margin: 4px 0 10px 20px; padding: 0; font-size: 12px; line-height: 1.55; }
        .jf-a4-ul li { margin-bottom: 4px; }
        .jf-a4-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 10px; }
        .jf-a4-table th, .jf-a4-table td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
        .jf-a4-table th { background: #fbf8f3; color: #7c2d12; }
        @page { size: ${CL_STATE.pageSize === "LETTER" ? "letter" : "A4"}; margin: 0.75in; }
      </style></head><body>${_buildPreviewHtml()}<script>setTimeout(()=>window.print(), 250);</script></body></html>`);
    win.document.close();
  }

  global.JournalCoverLetterStudio = {
    open,
    close,
    changeJournal,
    changePreset,
    updateField,
    updateHighlight,
    addHighlight,
    removeHighlight,
    toggleDeclaration,
    updateReviewer,
    addReviewerRow,
    removeReviewerRow,
    buildPlainTextLetter,
    buildCoverLetterDocxBlob,
    exportDocx,
    copyText,
    printPdf
  };
})(window);
