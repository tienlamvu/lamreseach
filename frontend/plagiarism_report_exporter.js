// ============================================================================
// Plagiarism Engine — Turnitin / iThenticate-Style Audit Report Exporter (v369)
// Generates:
//   1. Standalone Publication-Grade HTML / Print-to-PDF Originality Report
//   2. Reloadable Full JSON Audit Snapshot (.json)
//   3. Structured CSV Matched Passages & Sources Table (.csv)
// ============================================================================

(function (global) {
  "use strict";

  function _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function buildStandaloneHtmlReport(manuscript, report) {
    const dateStr = new Date().toLocaleString();
    const sim = Number(report.overallSimilarityPct || 0);
    const gaugeColor = sim < 15 ? "#15803d" : (sim <= 25 ? "#b45309" : "#b91c1c");
    const ex = report.exclusions || {};
    const activeExcl = [
      ex.excludeReferences ? "References" : null,
      ex.excludeQuotes ? "Direct Quotes" : null,
      ex.excludeFormulas ? "Formulas & Math" : null,
      ex.excludeMethodsBoilerplate ? "Methods Boilerplate" : null,
      ex.minMatchWords ? `Matches < ${ex.minMatchWords} words` : null,
      ex.minSourcePct > 0 ? `Sources < ${ex.minSourcePct}%` : null
    ].filter(Boolean).join(" · ") || "None";

    const sectionRows = (report.sectionBreakdown || []).map(sec => `
      <tr>
        <td><strong>${_esc(sec.label)}</strong></td>
        <td style="text-align:right;">${sec.auditableWords}</td>
        <td style="text-align:right;">${sec.matchedWords}</td>
        <td style="text-align:right;">${sec.flaggedSentences}</td>
        <td style="width:180px;">
          <div style="background:#f1ebe0; height:10px; border-radius:999px; overflow:hidden;">
            <div style="height:100%; width:${Math.min(100, sec.similarityPct)}%; background:${sec.similarityPct < 15 ? "#16a34a" : (sec.similarityPct <= 25 ? "#d97706" : "#dc2626")};"></div>
          </div>
        </td>
        <td style="text-align:right; font-weight:700;">${sec.similarityPct.toFixed(1)}%</td>
      </tr>
    `).join("");

    const classColors = {
      verbatim: { bg: "#fee2e2", border: "#dc2626", text: "#7f1d1d", lbl: "Verbatim" },
      mosaic: { bg: "#ffedd5", border: "#ea580c", text: "#7c2d12", lbl: "Mosaic" },
      semantic: { bg: "#f3e8ff", border: "#9333ea", text: "#581c87", lbl: "AI Semantic" },
      self: { bg: "#ccfbf1", border: "#0d9488", text: "#115e59", lbl: "Self-Overlap" }
    };

    const annotatedHtml = (manuscript.paragraphs || []).map(p => {
      if (p.isHeading) {
        return `<h3 class="ms-sec-h">${_esc(p.text)}</h3>`;
      }
      const sentsHtml = (p.sentenceIndices || []).map(si => {
        const s = manuscript.sentences[si];
        if (!s) return "";
        const m = report.sentenceMatches?.[si];
        if (!m) return `<span>${_esc(s.text)}</span> `;
        const cc = classColors[m.matchClass] || classColors.mosaic;
        return `<mark style="background:${cc.bg}; color:${cc.text}; border-bottom:2px solid ${cc.border}; padding:1px 3px; border-radius:3px;"><strong>[${m.sourceRank}]</strong> ${_esc(s.text)}</mark> `;
      }).join("");
      return `<p class="ms-p">${sentsHtml || _esc(p.text)}</p>`;
    }).join("\n");

    const sourceRows = (report.rankedSources || []).filter(s => !s.excluded).map(s => {
      const cc = classColors[s.topClass] || classColors.mosaic;
      return `
        <tr>
          <td style="text-align:center; font-weight:800; color:${cc.border};">[${s.rank}]</td>
          <td>
            <div style="font-weight:700; color:#1e293b;">${_esc(s.title)}</div>
            <div style="font-size:11px; color:#64748b;">
              ${_esc(s.authors || "")}${s.venue ? ` · <em>${_esc(s.venue)}</em>` : ""}${s.year ? ` (${_esc(s.year)})` : ""}
              ${s.doi ? ` · DOI: <a href="https://doi.org/${_esc(s.doi)}" target="_blank">${_esc(s.doi)}</a>` : ""}
            </div>
          </td>
          <td><span style="font-size:11px; padding:2px 6px; border-radius:4px; background:#f8fafc; border:1px solid #cbd5e1;">${_esc(s.channel)}</span></td>
          <td><span style="font-size:11px; font-weight:700; color:${cc.text}; background:${cc.bg}; padding:2px 6px; border-radius:4px;">${cc.lbl}</span></td>
          <td style="text-align:right;">${s.matchCount}</td>
          <td style="text-align:right; font-weight:800;">${s.similarityPct.toFixed(1)}%</td>
        </tr>
      `;
    }).join("");

    const bd = report.breakdown || {};
    const meta = report.scanMeta || {};

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Originality &amp; Plagiarism Audit Report — ${_esc(manuscript.docName)}</title>
<style>
  body { font-family: "Segoe UI", Inter, -apple-system, sans-serif; color: #1e293b; background: #faf6f0; margin: 0; padding: 24px; line-height: 1.6; }
  .sheet { max-width: 980px; margin: 0 auto; background: #ffffff; border: 1px solid #e5dccf; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
  .hero { background: linear-gradient(135deg, #3b2314 0%, #7c3512 100%); color: #fff; padding: 24px 28px; display: flex; justify-content: space-between; align-items: center; gap: 18px; flex-wrap: wrap; }
  .hero h1 { margin: 0; font-size: 20px; letter-spacing: -0.01em; }
  .hero-sub { font-size: 12px; color: #f3e2cf; margin-top: 5px; }
  .gauge { background: rgba(255,255,255,0.14); border: 2px solid rgba(255,255,255,0.35); border-radius: 12px; padding: 10px 18px; text-align: center; min-width: 120px; }
  .gauge-num { font-size: 32px; font-weight: 900; line-height: 1.1; }
  .gauge-lbl { font-size: 11px; opacity: 0.9; text-transform: uppercase; letter-spacing: 0.04em; }
  .sec { padding: 20px 28px; border-bottom: 1px solid #ede5d8; }
  .sec h2 { margin: 0 0 12px; font-size: 15px; color: #7c3512; border-left: 4px solid #b45309; padding-left: 10px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 14px; }
  .kpi { background: #fbf8f3; border: 1px solid #e7dfd2; border-radius: 8px; padding: 10px 12px; }
  .kpi span { display: block; font-size: 11px; color: #64748b; }
  .kpi strong { font-size: 18px; color: #0f172a; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #e7dfd2; text-align: left; vertical-align: top; }
  th { background: #f8f3eb; color: #475569; font-weight: 700; font-size: 11.5px; }
  .ms-sec-h { font-size: 14.5px; color: #7c3512; margin: 16px 0 6px; font-weight: 800; }
  .ms-p { margin: 0 0 10px; font-size: 13px; text-align: justify; }
  .legend-row { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; margin-bottom: 12px; }
  .lg { display: inline-flex; align-items: center; gap: 5px; font-weight: 700; }
  .lg i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; box-shadow: none; } }
</style>
</head>
<body>
<div class="sheet">
  <div class="hero">
    <div>
      <h1>Research Integrity &amp; Originality Audit Report</h1>
      <div class="hero-sub">
        <strong>Manuscript:</strong> ${_esc(manuscript.docName)} &nbsp;·&nbsp; <strong>Audit Date:</strong> ${_esc(dateStr)}<br/>
        <strong>Scan Depth:</strong> ${_esc(meta.depth || "Standard")} &nbsp;·&nbsp; <strong>Built-In On-Device AI:</strong> ${_esc(meta.aiModelId || "all-MiniLM-L6-v2")} (${_esc((meta.aiBackend || "wasm").toUpperCase())})<br/>
        <strong>Active Exclusions:</strong> ${_esc(activeExcl)}
      </div>
    </div>
    <div class="gauge" style="background:${gaugeColor}; border-color:rgba(255,255,255,0.5);">
      <div class="gauge-num">${sim.toFixed(1)}%</div>
      <div class="gauge-lbl">Overall Similarity</div>
    </div>
  </div>

  <div class="sec">
    <h2>Executive Similarity Summary (Non-Overlapping Turnitin Standard)</h2>
    <div class="kpi-grid">
      <div class="kpi"><span>Auditable Words</span><strong>${report.auditableWords.toLocaleString()}</strong></div>
      <div class="kpi"><span>Unique Matched Words</span><strong>${report.uniqueMatchedWords.toLocaleString()}</strong></div>
      <div class="kpi"><span>Unique Sources Matched</span><strong>${report.uniqueSourcesCount}</strong></div>
      <div class="kpi"><span>Highest Single Source</span><strong>${report.highestSingleSourcePct.toFixed(1)}%</strong></div>
    </div>
    <div class="legend-row">
      <span class="lg"><i style="background:#dc2626;"></i> Verbatim Copy: ${bd.verbatimPct || 0}%</span>
      <span class="lg"><i style="background:#ea580c;"></i> Mosaic / Patchwriting: ${bd.mosaicPct || 0}%</span>
      <span class="lg"><i style="background:#9333ea;"></i> Built-In AI Semantic Paraphrase: ${bd.semanticPct || 0}%</span>
      <span class="lg"><i style="background:#0d9488;"></i> Internal Self-Overlap: ${bd.selfPct || 0}%</span>
    </div>
  </div>

  <div class="sec">
    <h2>Section-by-Section Similarity Breakdown</h2>
    <table>
      <thead><tr><th>Section</th><th style="text-align:right;">Auditable Words</th><th style="text-align:right;">Matched Words</th><th style="text-align:right;">Flagged Sentences</th><th>Overlap Bar</th><th style="text-align:right;">Similarity</th></tr></thead>
      <tbody>${sectionRows || `<tr><td colspan="6" style="text-align:center; color:#64748b;">No auditable sections.</td></tr>`}</tbody>
    </table>
  </div>

  <div class="sec">
    <h2>Annotated Manuscript (Color-Coded Inline Attributions)</h2>
    ${annotatedHtml}
  </div>

  <div class="sec" style="border-bottom:none;">
    <h2>Matched Sources Appendix (${(report.rankedSources || []).filter(s => !s.excluded).length} Sources)</h2>
    <table>
      <thead><tr><th style="text-align:center;">#</th><th>Source &amp; Bibliographic Reference</th><th>Channel</th><th>Primary Match</th><th style="text-align:right;">Passages</th><th style="text-align:right;">Share</th></tr></thead>
      <tbody>${sourceRows || `<tr><td colspan="6" style="text-align:center; color:#64748b;">No overlapping sources matched above threshold.</td></tr>`}</tbody>
    </table>
  </div>
</div>
</body>
</html>`;
  }

  function exportHtmlReport(manuscript, report, { openPrint = false } = {}) {
    const html = buildStandaloneHtmlReport(manuscript, report);
    if (openPrint) {
      const w = window.open("", "_blank");
      if (w) {
        w.document.open();
        w.document.write(html);
        w.document.close();
        setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 350);
        return true;
      }
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const safeName = String(manuscript.docName || "manuscript").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    _download(`Originality_Audit_${safeName}_${stamp}.html`, html, "text/html;charset=utf-8");
    return true;
  }

  function exportJsonSnapshot(manuscript, report, matrix = null) {
    const payload = {
      schemaVersion: "matsci_plag_audit_v369",
      exportedAt: new Date().toISOString(),
      manuscript,
      report,
      matrix
    };
    const stamp = new Date().toISOString().slice(0, 10);
    const safeName = String(manuscript.docName || "manuscript").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    _download(`Originality_Snapshot_${safeName}_${stamp}.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  }

  function exportCsvReport(manuscript, report) {
    const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Source Rank", "Match Type", "Section", "Lexical %", "AI Semantic Cosine", "Manuscript Passage", "Matched Source Passage", "Source Title", "Authors", "Year", "DOI / URL", "Channel"].map(cell).join(",");
    const rows = [];
    Object.entries(report.sentenceMatches || {}).forEach(([sIdx, m]) => {
      const s = manuscript.sentences[Number(sIdx)];
      rows.push([
        `[${m.sourceRank}]`,
        m.matchClass,
        s?.sectionLabel || "",
        `${m.lexicalPct}%`,
        m.semanticScore ?? "",
        s?.text || "",
        m.sourcePassage || "",
        m.sourceTitle || "",
        m.sourceAuthors || "",
        m.sourceYear || "",
        m.sourceDoi ? `https://doi.org/${m.sourceDoi}` : (m.sourceUrl || ""),
        m.sourceChannel || ""
      ].map(cell).join(","));
    });
    const stamp = new Date().toISOString().slice(0, 10);
    const safeName = String(manuscript.docName || "manuscript").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
    _download(`Originality_Matches_${safeName}_${stamp}.csv`, "\uFEFF" + [header, ...rows].join("\r\n"), "text/csv;charset=utf-8");
  }

  global.PlagiarismReportExporter = {
    buildStandaloneHtmlReport,
    exportHtmlReport,
    exportJsonSnapshot,
    exportCsvReport
  };
})(typeof window !== "undefined" ? window : globalThis);
