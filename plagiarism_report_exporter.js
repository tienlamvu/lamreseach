// ============================================================================
// Plagiarism Engine — Turnitin / iThenticate-Style Audit Report Exporter (v371)
// Generates:
//   1. Standalone Publication-Grade HTML / Print-to-PDF Originality Report (Span-Level)
//   2. Reloadable Full JSON Audit Snapshot (.json)
//   3. Structured CSV Matched Phrase Spans & Sources Table (.csv)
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

  function _renderSpanHighlightedSentence(sentText, spans, classColors) {
    if (!spans || !spans.length) return `<span>${_esc(sentText)}</span>`;
    let out = "";
    let cursor = 0;
    for (const sp of spans) {
      const a = Math.max(cursor, sp.charStart || 0);
      const b = Math.min(sentText.length, sp.charEnd || sentText.length);
      if (a > cursor) out += `<span>${_esc(sentText.slice(cursor, a))}</span>`;
      if (b > a) {
        const cc = classColors[sp.matchClass] || classColors.mosaic;
        out += `<mark style="background:${cc.bg}; color:${cc.text}; border-bottom:2px solid ${cc.border}; padding:1px 3px; border-radius:3px;"><strong>[${sp.sourceRank}]</strong> ${_esc(sentText.slice(a, b))}</mark>`;
        cursor = b;
      }
    }
    if (cursor < sentText.length) out += `<span>${_esc(sentText.slice(cursor))}</span>`;
    return out;
  }

  function buildStandaloneHtmlReport(manuscript, report) {
    const dateStr = new Date().toLocaleString();
    const sim = Number(report.overallSimilarityPct || 0);
    const gaugeColor = sim < 15 ? "#15803d" : (sim <= 25 ? "#b45309" : "#b91c1c");
    const ex = report.exclusions || {};
    const activeExcl = [
      ex.excludeFrontMatter ? "Front-Matter (Authors/Affiliations/Emails)" : null,
      ex.excludeBackMatter ? "Back-Matter (Ack/Funding)" : null,
      ex.excludeReferences ? "References" : null,
      ex.excludeQuotes ? "Direct Quotes" : null,
      ex.excludeFormulas ? "Formulas & Math" : null,
      ex.excludeMethodsBoilerplate ? "Methods Boilerplate" : null,
      ex.minMatchWords ? `Contiguous phrases < ${ex.minMatchWords} words` : null,
      ex.smallSourceMode === "turnitin" ? "Sources < 1% & < 15w" : (ex.smallSourceMode === "1pct" ? "Sources < 1%" : (ex.smallSourceMode === "2pct" ? "Sources < 2%" : null))
    ].filter(Boolean).join(" · ") || "None";

    const sectionRows = (report.sectionBreakdown || []).map(sec => `
      <tr>
        <td><strong>${_esc(sec.label)}</strong></td>
        <td style="text-align:right;">${sec.auditableWords}</td>
        <td style="text-align:right;">${sec.matchedWords}</td>
        <td style="text-align:right;">${sec.flaggedSpans ?? sec.flaggedSentences ?? 0}</td>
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
      mosaic: { bg: "#ffedd5", border: "#ea580c", text: "#7c2d12", lbl: "Strict Mosaic" },
      self: { bg: "#ccfbf1", border: "#0d9488", text: "#115e59", lbl: "Self-Overlap" }
    };

    const annotatedHtml = (manuscript.paragraphs || []).map(p => {
      if (p.isHeading) return `<h3 class="ms-sec-h">${_esc(p.text)}</h3>`;
      const isExclBlock = (ex.excludeFrontMatter && p.isFrontMatter) || (ex.excludeBackMatter && p.isBackMatter) || (ex.excludeReferences && p.isReference);
      const sentsHtml = (p.sentenceIndices || []).map(si => {
        const s = manuscript.sentences[si];
        if (!s) return "";
        const spans = report.spansBySentence?.[si] || [];
        return _renderSpanHighlightedSentence(s.text, spans, classColors);
      }).join(" ");
      return `<p class="ms-p ${isExclBlock ? "ms-muted" : ""}">${sentsHtml || _esc(p.text)}</p>`;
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

    const advCount = (report.semanticAdvisories || []).length;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Originality Report — ${_esc(manuscript.docName)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; background: #fbf8f3; margin: 0; padding: 28px; line-height: 1.6; }
  .sheet { max-width: 1020px; margin: 0 auto; background: #fff; border: 1px solid #e7dfd1; border-radius: 12px; padding: 30px 36px; box-shadow: 0 8px 30px rgba(45,25,10,0.06); }
  .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #9a4412; padding-bottom: 16px; margin-bottom: 22px; gap: 16px; }
  .hdr h1 { margin: 0; font-size: 21px; color: #7c2d12; }
  .hdr .sub { font-size: 12.5px; color: #64748b; margin-top: 4px; }
  .score-pill { text-align: center; border: 2px solid ${gaugeColor}; border-radius: 12px; padding: 10px 20px; background: #fffdf9; min-width: 135px; }
  .score-pill .val { font-size: 32px; font-weight: 900; color: ${gaugeColor}; line-height: 1.05; }
  .score-pill .lbl { font-size: 11px; font-weight: 700; color: #64748b; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { background: #fbf8f3; border: 1px solid #e7dfd1; border-radius: 8px; padding: 10px 12px; }
  .kpi .k { font-size: 11px; color: #64748b; }
  .kpi .v { font-size: 17px; font-weight: 800; color: #1e293b; margin-top: 2px; }
  h2 { font-size: 15px; color: #7c2d12; margin: 24px 0 10px; border-left: 4px solid #b45309; padding-left: 9px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 6px; }
  th, td { border: 1px solid #e7dfd1; padding: 8px 10px; text-align: left; }
  th { background: #fbf8f3; font-weight: 700; color: #475569; }
  .ms-box { border: 1px solid #e7dfd1; border-radius: 10px; padding: 18px 22px; background: #fffdf9; font-size: 13.5px; line-height: 1.75; }
  .ms-sec-h { font-size: 14.5px; color: #7c2d12; margin: 16px 0 6px; }
  .ms-p { margin: 0 0 10px; text-align: justify; }
  .ms-muted { opacity: 0.52; font-size: 12px; }
  .excl-bar { font-size: 12px; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 12px; margin-bottom: 16px; }
  .print-btn { background: #9a4412; color: #fff; border: none; border-radius: 7px; padding: 8px 14px; font-weight: 700; cursor: pointer; font-size: 12.5px; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; box-shadow: none; padding: 0; } .no-print { display: none !important; } }
</style>
</head>
<body>
<div class="sheet">
  <div class="hdr">
    <div>
      <h1>Turnitin / iThenticate-Standard Originality Report</h1>
      <div class="sub"><strong>Document:</strong> ${_esc(manuscript.docName)} · <strong>Audited:</strong> ${_esc(dateStr)}</div>
      <div class="sub"><strong>Scoring Standard:</strong> Verified Contiguous Phrase Chains Only (Verbatim + Strict Mosaic) · <strong>AI Paraphrase Advisory (Separate):</strong> ${advCount} passage(s)</div>
    </div>
    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:8px;">
      <div class="score-pill">
        <div class="val">${sim.toFixed(1)}%</div>
        <div class="lbl">Turnitin Similarity Index</div>
      </div>
      <button class="print-btn no-print" onclick="window.print()">Print / Save as PDF</button>
    </div>
  </div>

  <div class="kpi-row">
    <div class="kpi"><div class="k">Body Words Audited</div><div class="v">${report.auditableWords.toLocaleString()}</div></div>
    <div class="kpi"><div class="k">Unique Matched Words</div><div class="v">${report.uniqueMatchedWords.toLocaleString()}</div></div>
    <div class="kpi"><div class="k">Matched Sources</div><div class="v">${report.uniqueSourcesCount}</div></div>
    <div class="kpi"><div class="k">Highest Single Source</div><div class="v">${report.highestSingleSourcePct.toFixed(1)}%</div></div>
  </div>

  <div class="excl-bar">
    <strong>Active iThenticate Exclusions:</strong> ${_esc(activeExcl)} &nbsp;|&nbsp;
    <strong>Lexical Breakdown:</strong> Verbatim ${report.breakdown?.verbatimPct || 0}% · Strict Mosaic ${report.breakdown?.mosaicPct || 0}% · Self-Overlap ${report.breakdown?.selfPct || 0}%
  </div>

  <h2>1. Section-by-Section Similarity Breakdown</h2>
  <table>
    <thead><tr><th>Manuscript Section</th><th style="text-align:right;">Audited Words</th><th style="text-align:right;">Matched Words</th><th style="text-align:right;">Flagged Spans</th><th>Distribution</th><th style="text-align:right;">Similarity</th></tr></thead>
    <tbody>${sectionRows || `<tr><td colspan="6" style="text-align:center; color:#64748b;">No auditable body sections detected.</td></tr>`}</tbody>
  </table>

  <h2>2. Span-Highlighted Annotated Manuscript</h2>
  <div class="ms-box">${annotatedHtml}</div>

  <h2>3. Matched Sources Appendix (${(report.rankedSources || []).filter(s => !s.excluded).length} Sources)</h2>
  <table>
    <thead><tr><th style="text-align:center;">Rank</th><th>Source Title, Authors &amp; DOI</th><th>Channel</th><th>Type</th><th style="text-align:right;">Spans</th><th style="text-align:right;">Overlap</th></tr></thead>
    <tbody>${sourceRows || `<tr><td colspan="6" style="text-align:center; color:#64748b;">No verified lexical matches above active thresholds.</td></tr>`}</tbody>
  </table>
</div>
</body>
</html>`;
  }

  function exportHtmlReport(manuscript, report, { openPrint = false } = {}) {
    const html = buildStandaloneHtmlReport(manuscript, report);
    if (openPrint) {
      const win = window.open("", "_blank");
      if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        return;
      }
    }
    const slug = String(manuscript.docName || "manuscript").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40);
    _download(`Originality_Report_${slug}_${new Date().toISOString().slice(0, 10)}.html`, html, "text/html;charset=utf-8");
  }

  function exportJsonSnapshot(manuscript, report, matrix = null) {
    const payload = { version: "v371", exportedAt: new Date().toISOString(), manuscript, report, matrix };
    const slug = String(manuscript.docName || "manuscript").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40);
    _download(`Plagiarism_Audit_${slug}_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  }

  function exportCsvReport(manuscript, report) {
    const rows = [[
      "Source Rank", "Match Type", "Section", "Matched Words", "Contiguous Run",
      "Local Alignment (%)", "Source Title", "Channel", "Year", "DOI / URL",
      "Exact Matched Phrase", "Matched Source Passage"
    ]];
    const spans = Object.values(report.spansById || {}).filter(sp => !sp.isAdvisory);
    for (const sp of spans) {
      const s = manuscript.sentences[sp.sentenceIdx];
      rows.push([
        `[${sp.sourceRank}]`,
        sp.matchClass,
        s?.sectionLabel || "",
        sp.audMatchedCount || 0,
        sp.longestRun || 0,
        sp.localAlignmentPct || 0,
        sp.sourceTitle || "",
        sp.sourceChannel || "",
        sp.sourceYear || "",
        sp.sourceDoi ? `https://doi.org/${sp.sourceDoi}` : (sp.sourceUrl || ""),
        sp.matchedPhraseText || "",
        sp.sourcePassage || ""
      ]);
    }
    const csv = "\uFEFF" + rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const slug = String(manuscript.docName || "manuscript").replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40);
    _download(`Plagiarism_Matched_Spans_${slug}_${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
  }

  global.PlagiarismReportExporter = {
    buildStandaloneHtmlReport,
    exportHtmlReport,
    exportJsonSnapshot,
    exportCsvReport
  };
})(window);
