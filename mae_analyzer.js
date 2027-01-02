// ============================================================================
// Magnetic Anisotropy Energy (MAE) & VCMA Analyzer (v285)
// Parses CASTEP *.castep / *.param / *.cell / *.cif / CSV folders across spin
// quantisation directions & external parameters (Electric Field, Doping, Strain),
// fits symmetry-adapted phenomenological MAE models (Hexagonal, Tetragonal,
// Orthorhombic, Cubic), computes periodic magnetostatic dipolar shape anisotropy
// E_dip, VCMA coefficients xi [fJ/(V*m)], anisotropy field H_k [T], thermal
// stability Delta = K_eff*V/(k_B*T), Bruno orbital anisotropy diagnostics, and
// renders 5 publication-grade interactive views including 2x3 polar/azimuthal
// rosettes and an interactive 3D anisotropy energy surface E(theta, phi).
// ============================================================================

const MAE_UNIT_META = {
  mev_fu:   { label: "meV/f.u.",  tex: "meV/f.u.",  fromEv: (ev, p) => (ev * 1e3) / Math.max(1e-6, p.zFu) },
  uev_fu:   { label: "µeV/f.u.",  tex: "µeV/f.u.",  fromEv: (ev, p) => (ev * 1e6) / Math.max(1e-6, p.zFu) },
  uev_atom: { label: "µeV/atom",  tex: "µeV/atom",  fromEv: (ev, p) => (ev * 1e6) / Math.max(1, p.nAtoms) },
  mj_m2:    { label: "mJ/m²",     tex: "mJ/m^{2}",  fromEv: (ev, p) => (ev * 1.602176634e-19) / (Math.max(1e-6, p.areaA2) * 1e-20) * 1e3 },
  kj_m3:    { label: "kJ/m³",     tex: "kJ/m^{3}",  fromEv: (ev, p) => (ev * 1.602176634e-19) / (Math.max(1e-6, p.volEffA3) * 1e-30) * 1e-3 },
  mj_m3:    { label: "MJ/m³",     tex: "MJ/m^{3}",  fromEv: (ev, p) => (ev * 1.602176634e-19) / (Math.max(1e-6, p.volEffA3) * 1e-30) * 1e-6 }
};

const MAE_STATE = {
  subView: "overview", // "overview" | "sweep" | "surface3d" | "orbital" | "shape"
  series: [],          // Array<{ id, name, group: 'A'|'B', xVal, checked, efield, isDemo, areaA2, thickNm, zFu, nAtoms, vectors, atoms, customRefPointId?, points: [...] }>
  activeSeriesId: null,
  pointsFilter: "all", // "all" | "active"
  fits: new Map(),     // seriesId -> fitted analysis object
  rotYaw: 0.65,
  rotPitch: 0.42,
  dragging3d: false,
  lastDrag: null,
  hoverInfo: null,
  dragBound: false,
  mouseBound: false,
  initialized: false,
  nextId: 1
};
window.MAE_STATE = MAE_STATE;

// ============================================================================
// 1. CASTEP File / Folder Parser (Orientation, Energy, E-Field, Spin, Structure)
// ============================================================================

function _maeExtractBestEnergy(txt, logParsed, energyPref = "auto") {
  const safeTxt = String(txt || "");
  const grabLast = (re) => {
    const m = [...safeTxt.matchAll(re)];
    return m.length ? parseFloat(m[m.length - 1][1]) : null;
  };
  const corrE = grabLast(/Total energy corrected for finite basis set\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  const zeroKE = grabLast(/NB est\.\s*0K energy\s*\(E-0\.5TS\)\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  const freeE = grabLast(/Final free energy\s*\(E-TS\)\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  let finalE = logParsed?.totalEnergyEv ?? grabLast(/Final energy(?:,\s*E)?\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  let scfTail = null;
  if (Array.isArray(logParsed?.scfCycles) && logParsed.scfCycles.length) {
    scfTail = logParsed.scfCycles[logParsed.scfCycles.length - 1].energy;
    if (!Number.isFinite(finalE)) finalE = scfTail;
  }
  const hasFailedScf = /Warning:\s*electronic minimisation did not converge|SCF cycle did not converge/i.test(safeTxt);
  const scfConverged = !hasFailedScf && (Number.isFinite(corrE) || Number.isFinite(zeroKE) || Number.isFinite(freeE) || /SCF converged|Final energy|Geometry optimization completed/i.test(safeTxt));
  const energyMap = { corrected: corrE, zeroK: zeroKE, free: freeE, final: finalE, scfTail };

  if (energyPref === "corrected" && Number.isFinite(corrE)) return { val: corrE, kind: "Finite-Basis Corr.", key: "corrected", energyMap, scfConverged };
  if (energyPref === "zeroK" && Number.isFinite(zeroKE)) return { val: zeroKE, kind: "Est. 0K", key: "zeroK", energyMap, scfConverged };
  if (energyPref === "free" && Number.isFinite(freeE)) return { val: freeE, kind: "Free (E−TS)", key: "free", energyMap, scfConverged };
  if (energyPref === "final" && Number.isFinite(finalE)) return { val: finalE, kind: "Final E", key: "final", energyMap, scfConverged };

  if (Number.isFinite(corrE)) return { val: corrE, kind: "Finite-Basis Corr.", key: "corrected", energyMap, scfConverged };
  if (Number.isFinite(zeroKE)) return { val: zeroKE, kind: "Est. 0K", key: "zeroK", energyMap, scfConverged };
  if (Number.isFinite(finalE)) return { val: finalE, kind: Number.isFinite(scfTail) && finalE === scfTail && !/Final energy/i.test(safeTxt) ? "SCF Tail" : "Final E", key: "final", energyMap, scfConverged };
  if (Number.isFinite(freeE)) return { val: freeE, kind: "Free (E−TS)", key: "free", energyMap, scfConverged };
  return { val: null, kind: "Missing", key: null, energyMap, scfConverged: false };
}

function _maeVecToSphericalDeg(vx, vy, vz) {
  const mag = Math.hypot(vx, vy, vz);
  if (mag < 1e-9) return null;
  const cx = vx / mag, cy = vy / mag, cz = Math.max(-1, Math.min(1, vz / mag));
  const theta = Math.acos(cz) * (180 / Math.PI);
  let phi = Math.atan2(cy, cx) * (180 / Math.PI);
  if (phi < 0) phi += 360;
  return { theta, phi, mag };
}

function _maeMillerToSphericalDeg(u, v, w, vectors) {
  if (vectors && vectors.length === 3) {
    const vx = u * vectors[0][0] + v * vectors[1][0] + w * vectors[2][0];
    const vy = u * vectors[0][1] + v * vectors[1][1] + w * vectors[2][1];
    const vz = u * vectors[0][2] + v * vectors[1][2] + w * vectors[2][2];
    const sp = _maeVecToSphericalDeg(vx, vy, vz);
    if (sp) return { theta: sp.theta, phi: sp.phi, dirLabel: `[${u}${v}${w}]` };
  }
  const sp = _maeVecToSphericalDeg(u, v, w);
  return sp ? { theta: sp.theta, phi: sp.phi, dirLabel: `[${u}${v}${w}]` } : null;
}

function _maeExtractCastepVectorSpin(castepTxt) {
  if (!castepTxt) return null;
  const txt = String(castepTxt).replace(/\r\n/g, "\n");
  // 1) Explicit vector spin lines
  const ivM = txt.match(/(?:Integrated\s+Spin\s+Vector|Total\s+Spin\s+Vector)\s*[:=]?\s*\(?\s*([+-]?[\d.eE+-]+)\s*[, ]\s*([+-]?[\d.eE+-]+)\s*[, ]\s*([+-]?[\d.eE+-]+)/i);
  if (ivM) {
    const vec = [parseFloat(ivM[1]), parseFloat(ivM[2]), parseFloat(ivM[3])];
    const mag = Math.hypot(...vec);
    if (mag > 1e-6) return { totalVec: vec, mag, source: "Integrated Spin Vec", atomSpins: [] };
  }
  // 2) Non-collinear Mulliken block (headers containing Spin(x)/(y)/(z) or Sx Sy Sz)
  const mIdx = txt.lastIndexOf("Atomic Populations (Mulliken)");
  if (mIdx !== -1) {
    const mSub = txt.slice(mIdx, mIdx + 45000);
    const hdr = mSub.slice(0, Math.max(0, mSub.indexOf("====================")));
    const isVecMull = /Spin\s*\(\s*[xyz]\s*\)|Spin\s+x\s+y\s+z|Sx\s+Sy\s+Sz/i.test(hdr);
    const tblM = mSub.match(/={18,}\n([\s\S]*?)={18,}/);
    if (isVecMull && tblM) {
      let sx = 0, sy = 0, sz = 0;
      const atomSpins = [];
      tblM[1].split("\n").forEach(ln => {
        // Matches: Fe 1 0.45 6.12 6.45 0.00 13.02  0.98  0.02 0.04 2.85  OR similar 3-vector tails
        const m = ln.match(/^\s*([A-Za-z]{1,2})\s+(\d+)\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/);
        if (m) {
          const ax = parseFloat(m[3]), ay = parseFloat(m[4]), az = parseFloat(m[5]);
          sx += ax; sy += ay; sz += az;
          atomSpins.push({ element: m[1], ion: parseInt(m[2], 10), vec: [ax, ay, az], spin: Math.hypot(ax, ay, az) });
        }
      });
      const mag = Math.hypot(sx, sy, sz);
      if (mag > 1e-6 && atomSpins.length) {
        return { totalVec: [sx, sy, sz], mag, source: "Mulliken SpinVec", atomSpins };
      }
    }
  }
  return null;
}

function _maeExtractOrbitalFromCastep(castepTxt) {
  if (!castepTxt) return null;
  const m = String(castepTxt).match(/(?:Integrated\s+Orbital|Orbital\s+Magnetic\s+Moment|Total\s+Orbital\s+Moment)[^\n]*?[=:]\s*([+-]?[\d.eE+-]+)/i);
  return m ? parseFloat(m[1]) : null;
}

function _maeExtractSpinVectorAndAngles(castepTxt, paramTxt, cellTxt, relPath, vectors, xsdTxt = "") {
  const txtAll = `${paramTxt || ""}\n${castepTxt || ""}`;

  // Priority 1: Explicit spin quantisation axis in .param / .castep (UK & US spellings)
  const qM = txtAll.match(/(?:spin_)?quanti[sz]ation_axis\s*[:=]\s*([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/i)
    || txtAll.match(/%block\s+(?:spin_)?quanti[sz]ation_axis[\s\S]*?([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)[\s\S]*?%endblock/i);
  if (qM) {
    const sp = _maeVecToSphericalDeg(parseFloat(qM[1]), parseFloat(qM[2]), parseFloat(qM[3]));
    if (sp) return { theta: sp.theta, phi: sp.phi, dirLabel: `q=[${qM[1]} ${qM[2]} ${qM[3]}]`, source: "quantisation_axis", confidence: "high", spinVec: [parseFloat(qM[1]), parseFloat(qM[2]), parseFloat(qM[3])] };
  }

  // Priority 2: Self-consistent Non-Collinear Vector Spin from .castep (Integrated Spin Vector or Mulliken SpinVec)
  const vecSpin = _maeExtractCastepVectorSpin(castepTxt);
  if (vecSpin) {
    const sp = _maeVecToSphericalDeg(...vecSpin.totalVec);
    if (sp) {
      return {
        theta: sp.theta, phi: sp.phi,
        dirLabel: `(${vecSpin.totalVec.map(v => v.toFixed(2)).join(",")})`,
        source: vecSpin.source, confidence: "high",
        spinVec: vecSpin.totalVec, scfMag: vecSpin.mag
      };
    }
  }

  // Priority 3: .cell / echoed .castep per-atom SPIN=(sx sy sz) OR paren-free SPIN = sx sy sz OR .xsd NonCollinearSpin
  const spinTxt = `${cellTxt || ""}\n${castepTxt || ""}`;
  const spinVecRe = /SPIN\s*[:=]\s*(?:\(\s*([+-]?[\d.eE+-]+)[\s,]+([+-]?[\d.eE+-]+)[\s,]+([+-]?[\d.eE+-]+)\s*\)|([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+))/gi;
  let sx = 0, sy = 0, sz = 0, cnt = 0, sm;
  while ((sm = spinVecRe.exec(spinTxt)) !== null) {
    const vx = parseFloat(sm[1] ?? sm[4]), vy = parseFloat(sm[2] ?? sm[5]), vz = parseFloat(sm[3] ?? sm[6]);
    if (Number.isFinite(vx) && Number.isFinite(vy) && Number.isFinite(vz)) {
      sx += vx; sy += vy; sz += vz; cnt++;
    }
  }
  if (cnt === 0 && xsdTxt) {
    const xSpinRe = /(?:NonCollinearSpin|FormalSpinVec|Spin)\s*=\s*"\s*\(?\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*\)?\s*"/gi;
    while ((sm = xSpinRe.exec(xsdTxt)) !== null) {
      sx += parseFloat(sm[1]); sy += parseFloat(sm[2]); sz += parseFloat(sm[3]); cnt++;
    }
  }
  if (cnt > 0) {
    const sp = _maeVecToSphericalDeg(sx, sy, sz);
    if (sp) {
      return {
        theta: sp.theta, phi: sp.phi,
        dirLabel: `SPIN(${(sx/cnt).toFixed(1)},${(sy/cnt).toFixed(1)},${(sz/cnt).toFixed(1)})`,
        source: cellTxt ? ".cell SPIN" : ".xsd/.castep SPIN", confidence: "high",
        spinVec: [sx, sy, sz]
      };
    }
  }

  // Priority 4: Folder / Filename tokens (supports theta/phi AND arbitrary Miller directions!)
  const pStr = String(relPath || "");
  const thM = pStr.match(/(?:^|[\/_\-\s])(?:theta|th)[_\-=]?([+-]?\d+(?:\.\d+)?)/i);
  const phM = pStr.match(/(?:^|[\/_\-\s])(?:phi|az)[_\-=]?([+-]?\d+(?:\.\d+)?)/i);
  const tpM = pStr.match(/(?:^|[\/_\-\s])t(\d+(?:\.\d+)?)[_\-]p(\d+(?:\.\d+)?)/i);
  if (tpM) {
    return { theta: parseFloat(tpM[1]), phi: parseFloat(tpM[2]), dirLabel: `t${tpM[1]}° p${tpM[2]}°`, source: "path θ,φ", confidence: "high" };
  }
  if (thM || phM) {
    const th = thM ? parseFloat(thM[1]) : 90;
    const ph = phM ? parseFloat(phM[1]) : 0;
    return { theta: th, phi: ph, dirLabel: `θ=${th}° φ=${ph}°`, source: "path angle", confidence: "high" };
  }

  const hklToAngle = (u, v, w, srcTag = `path [${u}${v}${w}]`) => {
    const r = _maeMillerToSphericalDeg(u, v, w, vectors);
    return r ? { ...r, source: srcTag, confidence: "high" } : null;
  };

  // Explicit bracketed or separated 3-component Miller index, e.g. [1-10], [2 1 0], 1_1_0, 0_0_1
  const genBracketM = pStr.match(/\[\s*([+-]?\d)\s*[_\s,]?\s*([+-]?\d)\s*[_\s,]?\s*([+-]?\d)\s*\]/);
  if (genBracketM) {
    const res = hklToAngle(parseInt(genBracketM[1], 10), parseInt(genBracketM[2], 10), parseInt(genBracketM[3], 10));
    if (res) return res;
  }
  if (/(?:^|[\/_\-\s\[])001(?:[\/_\-\s\].]|$)|(?:^|[\/_\-\s])(?:oop|out[-_ ]?of[-_ ]?plane|perp|c[-_ ]axis|z[-_ ]axis)(?:[\/_\-\s.]|$)|\/[cz]\//i.test(pStr)) {
    return { theta: 0, phi: 0, dirLabel: "[001]", source: "path OOP", confidence: "high" };
  }
  if (/(?:^|[\/_\-\s\[])100(?:[\/_\-\s\].]|$)|(?:^|[\/_\-\s])(?:ip|in[-_ ]?plane|para|a[-_ ]axis|x[-_ ]axis)(?:[\/_\-\s.]|$)|\/[ax]\//i.test(pStr)) {
    return hklToAngle(1, 0, 0, "path [100]") || { theta: 90, phi: 0, dirLabel: "[100]", source: "path IP", confidence: "high" };
  }
  if (/(?:^|[\/_\-\s\[])010(?:[\/_\-\s\].]|$)|(?:^|[\/_\-\s])(?:b[-_ ]axis|y[-_ ]axis)(?:[\/_\-\s.]|$)|\/[by]\//i.test(pStr)) {
    return hklToAngle(0, 1, 0, "path [010]") || { theta: 90, phi: 90, dirLabel: "[010]", source: "path [010]", confidence: "high" };
  }
  if (/(?:^|[\/_\-\s\[])110(?:[\/_\-\s\].]|$)/i.test(pStr)) {
    return hklToAngle(1, 1, 0, "path [110]") || { theta: 90, phi: 45, dirLabel: "[110]", source: "path [110]", confidence: "high" };
  }
  if (/(?:^|[\/_\-\s\[])120(?:[\/_\-\s\].]|$)/i.test(pStr)) {
    return hklToAngle(1, 2, 0, "path [120]") || { theta: 90, phi: 60, dirLabel: "[120]", source: "path [120]", confidence: "high" };
  }
  if (/(?:^|[\/_\-\s\[])111(?:[\/_\-\s\].]|$)/i.test(pStr)) {
    return hklToAngle(1, 1, 1, "path [111]") || { theta: 54.736, phi: 45, dirLabel: "[111]", source: "path [111]", confidence: "high" };
  }
  const sepMillerM = pStr.match(/(?:^|[\/_\-\s])([012])_([012])_([012])(?:[\/_\-\s.]|$)/);
  if (sepMillerM) {
    const res = hklToAngle(parseInt(sepMillerM[1], 10), parseInt(sepMillerM[2], 10), parseInt(sepMillerM[3], 10));
    if (res) return res;
  }
  const degM = pStr.match(/(?:^|[\/_\-\s])([+-]?\d+(?:\.\d+)?)\s*deg(?:[\/_\-\s.]|$)/i);
  if (degM) {
    const th = parseFloat(degM[1]);
    return { theta: th, phi: 0, dirLabel: `θ=${th}°`, source: "path deg", confidence: "medium" };
  }
  return { theta: 0, phi: 0, dirLabel: "[001]*", source: "default", confidence: "low" };
}

function _maeExtractConditionMeta(relPath, castepTxt, paramTxt, cellTxt) {
  // 1) Check external E-field from explicit CASTEP inputs first (require actual digits so unit line 'eV/ang/e' never matches!)
  const numTok = "([+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)";
  const efBlockRe = new RegExp(`%block\\s+external_efield[\\s\\S]*?(?:^|\\n)\\s*${numTok}\\s+${numTok}\\s+${numTok}[\\s\\S]*?%endblock`, "i");
  const txtAll = `${cellTxt || ""}\n${paramTxt || ""}\n${castepTxt || ""}`;
  const efM = txtAll.match(efBlockRe) || (castepTxt || "").match(/External\s+electric\s+field[^\n]*?:\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/i);
  let efield = efM ? parseFloat(efM[3]) : null;
  if (efM && Math.abs(efield) < 1e-6) {
    const ex = parseFloat(efM[1]), ey = parseFloat(efM[2]);
    if (Math.hypot(ex, ey) > 1e-6) efield = Math.hypot(ex, ey);
  }

  // 2) Clean path by stripping orientation / stage / generic run subfolder tokens & filename to infer condition folder
  const normPath = String(relPath || "").replace(/\\/g, "/");
  let cleaned = normPath
    .replace(/(?:^|\/)(?:001|100|010|110|120|111|oop|ip|perp|theta[_\-=]?\d+(?:\.\d+)?(?:[_\-]phi[_\-=]?\d+(?:\.\d+)?)?|phi[_\-=]?\d+(?:\.\d+)?|t\d+(?:\.\d+)?_p\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*deg|[xyzabc])(?=\/|$)/gi, "")
    .replace(/(?:^|\/)(?:0?2_)?stage2[_\-]?soc[_\-]?mae(?=\/|$)/gi, "")
    .replace(/\/[^/]+$/, "")
    .replace(/^\/+|\/+$/g, "");
  // Strip trailing generic single-orientation run subfolder (e.g. dir_1, run_2, calc3, spin_a) when parent directory exists
  if (cleaned.includes("/")) {
    cleaned = cleaned.replace(/\/(?:dir|run|calc|job|spin|mag|axis|angle|ori(?:ent)?|pt|step)[_\-]?\w*$/i, "");
  }

  // Extract explicit E-field token from path (supports E_+1.0VA_q_0.0, +1.0VA, -0.5V_A, E=0.2)
  const eFromPath = normPath.match(/(?:^|[\/_\-\s=])(?:E[_\-=])?([+-]?\d+(?:\.\d+)?)\s*(?:v_a|vpa|va|v)(?=[\/_\-\s.]|$)/i);
  if (efield === null && eFromPath) efield = parseFloat(eFromPath[1]);
  const qFromPath = normPath.match(/(?:^|[\/_\-\s])q[_\-=]([+-]?\d+(?:\.\d+)?)(?=[\/_\-\s.]|$)/i);
  const qVal = qFromPath ? parseFloat(qFromPath[1]) : NaN;
  const numM = (cleaned || "").match(/(?:^|[\/_\-\s=])([+-]?\d+(?:\.\d+)?)\s*(?:v_a|vpa|va|v|fu|f\.u\.|%|gpa|k|ev)?(?=[\/_\-\s]|$)/i);
  const xVal = efield !== null ? efield : (Number.isFinite(qVal) ? qVal : (numM ? parseFloat(numM[1]) : NaN));

  const rootDir = normPath.includes("/") ? normPath.split("/")[0].trim() : "";
  let condName = cleaned ? cleaned.replace(/\//g, " · ") : (rootDir || "");
  if (!condName && efield !== null) condName = `${efield >= 0 && efield !== 0 ? "+" : ""}${efield} V/Å`;
  if (!condName) condName = "Default Condition";

  return { condName, efield, xVal };
}

async function handleMaeFilesUpload(event, append = true, isFolder = false) {
  const rawFiles = Array.from(event?.target?.files || []);
  if (event?.target) event.target.value = "";
  if (!rawFiles.length) return;

  // Check if CSV/TSV tabular dataset was uploaded directly
  const csvFiles = rawFiles.filter(f => /\.(csv|tsv|txt|json)$/i.test(f.name) && !f.name.endsWith(".castep"));
  const dftFiles = rawFiles.filter(f => /\.(castep|param|cell|cif|xsd)$/i.test(f.name) && !/_(bandstr|dos|optics|phonon)\./i.test(f.name));

  if (!append || MAE_STATE.series.every(s => s.isDemo)) {
    MAE_STATE.series = [];
  }

  let addedPoints = 0;

  // Group CASTEP files by directory/stem run + pair auxiliary .param/.cell/.xsd/.cif inside same directory!
  if (dftFiles.length) {
    const runs = new Map();
    const dirAux = new Map();
    for (const f of dftFiles) {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")).toLowerCase() : "";
      const stem = rel.replace(/\.[^/.]+$/, "").toLowerCase();
      if (!runs.has(stem)) runs.set(stem, { rel, dir, name: f.name.replace(/\.[^/.]+$/, "") });
      const rec = runs.get(stem);
      const low = f.name.toLowerCase();
      const txt = await f.text();
      if (low.endsWith(".castep")) rec.castep = txt;
      else if (low.endsWith(".param")) rec.param = txt;
      else if (low.endsWith(".cell")) rec.cell = txt;
      else if (low.endsWith(".xsd")) rec.xsd = txt;
      else if (low.endsWith(".cif")) rec.cif = txt;

      if (!low.endsWith(".castep")) {
        if (!dirAux.has(dir)) dirAux.set(dir, { param: [], cell: [], xsd: [], cif: [] });
        const da = dirAux.get(dir);
        if (low.endsWith(".param")) da.param.push(txt);
        else if (low.endsWith(".cell")) da.cell.push(txt);
        else if (low.endsWith(".xsd")) da.xsd.push(txt);
        else if (low.endsWith(".cif")) da.cif.push(txt);
      }
    }

    const energyPref = document.getElementById("mae-energy-type")?.value || "auto";
    const folderMode = document.getElementById("mae-folder-mode")?.value || "new_case";
    const batchStartIdx = MAE_STATE.series.length;
    const roEl = document.getElementById("mae-plot-readout");
    if (roEl) roEl.textContent = "Hover over any polar rosette or angular curve to inspect θ, φ, MAE(θ), ΔE(φ), and anisotropy constants.";

    runs.forEach(run => {
      if (!run.castep) return;
      // Pair any unique/single-folder .param/.cell/.xsd/.cif when stem differs from .castep filename
      const da = dirAux.get(run.dir);
      if (da) {
        if (!run.param && da.param.length === 1) run.param = da.param[0];
        if (!run.cell && da.cell.length === 1) run.cell = da.cell[0];
        if (!run.xsd && da.xsd.length === 1) run.xsd = da.xsd[0];
        if (!run.cif && da.cif.length === 1) run.cif = da.cif[0];
      }

      const log = typeof parseCastepOutputLog === "function" ? parseCastepOutputLog(run.castep) : null;
      const mull = typeof parseCastepMullikenAnalysis === "function" ? parseCastepMullikenAnalysis(run.castep) : null;
      const cellParsed = (!log?.vectors && run.cell && typeof parseCastepCellText === "function")
        ? parseCastepCellText(run.cell, run.name) : null;
      const xsdParsed = ((!log?.vectors && !cellParsed?.vectors) && run.xsd && typeof parseMaterialsStudioXsd === "function")
        ? parseMaterialsStudioXsd(run.xsd, run.name) : null;
      const cifParsed = ((!log?.vectors && !cellParsed?.vectors && !xsdParsed?.vectors) && run.cif && typeof parseCifFullCrystal === "function")
        ? parseCifFullCrystal(run.cif, run.name) : null;
      const vectors = log?.vectors || cellParsed?.vectors || xsdParsed?.vectors || cifParsed?.vectors || null;
      const atoms = log?.atoms?.length ? log.atoms : (cellParsed?.atoms?.length ? cellParsed.atoms : (xsdParsed?.atoms?.length ? xsdParsed.atoms : (cifParsed?.atoms || [])));

      const energyObj = _maeExtractBestEnergy(run.castep, log, energyPref);
      if (!Number.isFinite(energyObj.val)) return;

      const ang = _maeExtractSpinVectorAndAngles(run.castep, run.param, run.cell, run.rel, vectors, run.xsd || "");
      const cond = _maeExtractConditionMeta(run.rel, run.castep, run.param, run.cell);
      const isSoc = /spin-orbit coupling\s*:\s*on/i.test(run.castep)
        || /spin_orbit_coupling\s*[:=]\s*true/i.test(run.param || "")
        || /noncollinear/i.test(run.castep);
      const orbMag = _maeExtractOrbitalFromCastep(run.castep);
      const spinTot = ang.scfMag ?? mull?.integratedSpin ?? mull?.integratedAbsSpin ?? (() => {
        const m = run.castep.match(/Integrated Spin Density\s*=\s*([+-]?[\d.]+)/i);
        return m ? parseFloat(m[1]) : 0;
      })();

      const areaA2 = vectors ? Math.hypot(
        vectors[0][1] * vectors[1][2] - vectors[0][2] * vectors[1][1],
        vectors[0][2] * vectors[1][0] - vectors[0][0] * vectors[1][2],
        vectors[0][0] * vectors[1][1] - vectors[0][1] * vectors[1][0]
      ) : 13.2;

      let ser = null;
      if (folderMode === "append_active" && MAE_STATE.series.length > 0) {
        ser = _maeGetActiveSeries();
      } else {
        // When appending a new folder, never accidentally merge into a DIFFERENT earlier folder unless condition matches inside THIS same upload batch
        ser = MAE_STATE.series.find((s, idx) => s.name === cond.condName && (idx >= batchStartIdx || !isFolder));
        if (!ser && isFolder && MAE_STATE.series.some(s => s.name === cond.condName)) {
          cond.condName = `${cond.condName} (#${MAE_STATE.series.length + 1})`;
        }
      }

      if (!ser) {
        const sid = `mae_${MAE_STATE.nextId++}`;
        const xAssign = Number.isFinite(cond.xVal) ? cond.xVal : MAE_STATE.series.length;
        ser = {
          id: sid,
          name: cond.condName,
          group: (cond.efield !== null && cond.efield < 0) ? "B" : "A",
          xVal: xAssign,
          checked: true,
          efield: cond.efield,
          isDemo: false,
          zFu: Number(document.getElementById("mae-z-fu")?.value) || 1,
          areaA2,
          thickNm: Number(document.getElementById("mae-thick-nm")?.value) || 0.72,
          nAtoms: atoms.length || 6,
          vectors,
          atoms,
          points: []
        };
        MAE_STATE.series.push(ser);
        MAE_STATE.activeSeriesId = sid;
      }

      // Skip identical duplicate file path re-upload into the same condition cleanly
      if (ser.points.some(ep => ep.rawRelPath && ep.rawRelPath === run.rel)) return;

      ser.points.push({
        id: `pt_${MAE_STATE.nextId++}`,
        label: run.name,
        rawRelPath: run.rel,
        theta: ang.theta,
        phi: ang.phi,
        dirLabel: ang.dirLabel,
        angleSource: ang.source || "path",
        confidence: ang.confidence || "high",
        spinVec: ang.spinVec || null,
        orbMag,
        scfConverged: energyObj.scfConverged,
        energyEv: energyObj.val,
        energyKind: energyObj.kind,
        energyMap: energyObj.energyMap,
        castepText: run.castep,
        paramText: run.param || "",
        cellText: run.cell || "",
        xsdText: run.xsd || "",
        spinMag: Math.abs(spinTot),
        mulliken: mull,
        isSoc,
        enabled: true
      });
      addedPoints++;
    });
  }

  // Parse CSV/TSV summary table if uploaded
  for (const f of csvFiles) {
    const txt = await f.text();
    const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#"));
    if (lines.length < 2) continue;
    const sep = lines[0].includes("\t") ? "\t" : (lines[0].includes(",") ? "," : /\s+/);
    const hdr = lines[0].split(sep).map(h => h.trim().toLowerCase());
    const iTh = hdr.findIndex(h => h.includes("theta"));
    const iPh = hdr.findIndex(h => h.includes("phi"));
    const iEn = hdr.findIndex(h => h.includes("energy") || h === "e" || h.includes("e_ev"));
    const iCond = hdr.findIndex(h => h.includes("cond") || h.includes("series") || h.includes("field"));
    const iX = hdr.findIndex(h => h === "x" || h.includes("sweep") || h.includes("efield"));
    const iSp = hdr.findIndex(h => h.includes("spin") || h.includes("mom"));
    if (iTh === -1 || iEn === -1) continue;

    lines.slice(1).forEach((ln, rIdx) => {
      const cols = ln.split(sep).map(c => c.trim());
      const th = parseFloat(cols[iTh]), en = parseFloat(cols[iEn]);
      const ph = iPh !== -1 ? (parseFloat(cols[iPh]) || 0) : 0;
      if (!Number.isFinite(th) || !Number.isFinite(en)) return;
      const condName = iCond !== -1 && cols[iCond] ? cols[iCond] : f.name.replace(/\.[^/.]+$/, "");
      const xVal = iX !== -1 && Number.isFinite(parseFloat(cols[iX])) ? parseFloat(cols[iX]) : 0;
      let ser = MAE_STATE.series.find(s => s.name === condName);
      if (!ser) {
        const sid = `mae_${MAE_STATE.nextId++}`;
        ser = {
          id: sid, name: condName, group: xVal < 0 ? "B" : "A", xVal, checked: true,
          efield: iX !== -1 ? xVal : null, isDemo: false,
          zFu: Number(document.getElementById("mae-z-fu")?.value) || 1,
          areaA2: Number(document.getElementById("mae-area-a2")?.value) || 13.2,
          thickNm: Number(document.getElementById("mae-thick-nm")?.value) || 0.72,
          nAtoms: 6, vectors: null, atoms: [], points: []
        };
        MAE_STATE.series.push(ser);
        MAE_STATE.activeSeriesId = sid;
      }
      ser.points.push({
        id: `pt_${MAE_STATE.nextId++}`, label: `${condName}_#${rIdx + 1}`,
        theta: th, phi: ph, dirLabel: `θ=${th}° φ=${ph}°`,
        energyEv: en, energyKind: "CSV", spinMag: iSp !== -1 ? (parseFloat(cols[iSp]) || 2.0) : 2.0,
        mulliken: null, isSoc: true
      });
      addedPoints++;
    });
  }

  if (!addedPoints) {
    if (typeof showToast === "function") showToast("No valid CASTEP energy/orientation entries found in selected files.", "warning");
    return;
  }
  MAE_STATE.series.sort((a, b) => (a.xVal || 0) - (b.xVal || 0));
  syncSidebarGeometryFromActiveSeries();
  recomputeAndRenderMae();
  if (typeof showToast === "function") showToast(`🧲 Loaded ${addedPoints} spin-orientation calculation(s) across ${MAE_STATE.series.length} condition(s).`, "success");
}
window.handleMaeFilesUpload = handleMaeFilesUpload;

function importMaeFromCastAn() {
  const st = window.CASTEP_STUDIO_STATE;
  const jobs = Array.isArray(st?.jobs) ? st.jobs.filter(j => j.castep_text) : [];
  if (!jobs.length) {
    if (typeof showToast === "function") showToast("No CASTEP jobs with .castep output found in Data Analysis.", "warning");
    return;
  }
  if (MAE_STATE.series.every(s => s.isDemo)) MAE_STATE.series = [];
  let added = 0;
  const energyPref = document.getElementById("mae-energy-type")?.value || "auto";
  jobs.forEach(job => {
    const log = typeof parseCastepOutputLog === "function" ? parseCastepOutputLog(job.castep_text) : null;
    const mull = typeof parseCastepMullikenAnalysis === "function" ? parseCastepMullikenAnalysis(job.castep_text) : null;
    const energyObj = _maeExtractBestEnergy(job.castep_text, log, energyPref);
    if (!Number.isFinite(energyObj.val)) return;
    const ang = _maeExtractSpinVectorAndAngles(job.castep_text, job.param_text, job.cell_text, job.material || job.seed || "", log?.vectors);
    const cond = _maeExtractConditionMeta(job.material || job.seed || "CastAn", job.castep_text, job.param_text, job.cell_text);
    let ser = MAE_STATE.series.find(s => s.name === cond.condName);
    if (!ser) {
      const sid = `mae_${MAE_STATE.nextId++}`;
      ser = {
        id: sid, name: cond.condName, group: (cond.efield !== null && cond.efield < 0) ? "B" : "A",
        xVal: cond.xVal, checked: true, efield: cond.efield, isDemo: false,
        zFu: 1, areaA2: 13.2, thickNm: 0.72, nAtoms: log?.atoms?.length || 6,
        vectors: log?.vectors || null, atoms: log?.atoms || [], points: []
      };
      MAE_STATE.series.push(ser);
      MAE_STATE.activeSeriesId = sid;
    }
    ser.points.push({
      id: `pt_${MAE_STATE.nextId++}`, label: job.seed || job.material || "Job",
      rawRelPath: job.material || job.seed || "",
      theta: ang.theta, phi: ang.phi, dirLabel: ang.dirLabel,
      angleSource: ang.source || "CastAn", confidence: ang.confidence || "high",
      spinVec: ang.spinVec || null, orbMag: _maeExtractOrbitalFromCastep(job.castep_text),
      scfConverged: energyObj.scfConverged,
      energyEv: energyObj.val, energyKind: energyObj.kind, energyMap: energyObj.energyMap,
      castepText: job.castep_text, paramText: job.param_text || "", cellText: job.cell_text || "",
      spinMag: Math.abs(ang.scfMag ?? mull?.integratedSpin ?? mull?.integratedAbsSpin ?? 2.0), mulliken: mull,
      isSoc: /spin-orbit coupling\s*:\s*on/i.test(job.castep_text) || /noncollinear/i.test(job.castep_text),
      enabled: true
    });
    added++;
  });
  recomputeAndRenderMae();
  if (typeof showToast === "function") showToast(`🔬 Imported ${added} CastAn job(s) into MAE Analyzer.`, "success");
}
window.importMaeFromCastAn = importMaeFromCastAn;

function addMaeManualPoint() {
  if (MAE_STATE.series.every(s => s.isDemo)) {
    MAE_STATE.series = [];
  }
  let ser = MAE_STATE.series.find(s => s.id === MAE_STATE.activeSeriesId) || MAE_STATE.series[0];
  if (!ser) {
    const sid = `mae_${MAE_STATE.nextId++}`;
    ser = {
      id: sid, name: "Manual Series", group: "A", xVal: 0, checked: true, efield: 0, isDemo: false,
      zFu: Number(document.getElementById("mae-z-fu")?.value) || 1,
      areaA2: Number(document.getElementById("mae-area-a2")?.value) || 13.2,
      thickNm: Number(document.getElementById("mae-thick-nm")?.value) || 0.72,
      nAtoms: 6, vectors: null, atoms: [], points: [
        { id: `pt_${MAE_STATE.nextId++}`, label: "[001]", theta: 0, phi: 0, dirLabel: "[001]", energyEv: -3500.0000, energyKind: "Manual", spinMag: 3.0, mulliken: null, isSoc: true },
        { id: `pt_${MAE_STATE.nextId++}`, label: "[100]", theta: 90, phi: 0, dirLabel: "[100]", energyEv: -3499.9985, energyKind: "Manual", spinMag: 3.0, mulliken: null, isSoc: true }
      ]
    };
    MAE_STATE.series.push(ser);
    MAE_STATE.activeSeriesId = sid;
  } else {
    const baseE = ser.points[0]?.energyEv ?? -3500.0;
    ser.points.push({
      id: `pt_${MAE_STATE.nextId++}`,
      label: `pt_${ser.points.length + 1}`,
      theta: 90,
      phi: (ser.points.length * 30) % 360,
      dirLabel: "Custom",
      energyEv: baseE + 0.001,
      energyKind: "Manual",
      spinMag: 3.0,
      mulliken: null,
      isSoc: true
    });
  }
  recomputeAndRenderMae();
}
window.addMaeManualPoint = addMaeManualPoint;

// ============================================================================
// 2. Benchmark Demo Datasets (Reproducing Uploaded 6-Panel + Single/Sweep Cases)
// ============================================================================

function _maeBuildSyntheticHexPoints(name, eBase, k1Mev, k2Mev, k6Uev, spinMu, opts = {}) {
  const pts = [];
  const pAzShift = opts.azPhaseRad || 0;
  // Polar scan points in y-z plane (phi = 90) from 0 to 90 deg
  [0, 30, 45, 60, 90].forEach(th => {
    const s = Math.sin((th * Math.PI) / 180);
    const ePolar = (k1Mev * s * s + k2Mev * s * s * s * s) * 1e-3;
    pts.push({
      id: `pt_${MAE_STATE.nextId++}`,
      label: `${name}_yz_t${th}`,
      theta: th, phi: 90, dirLabel: th === 0 ? "[001]" : (th === 90 ? "[010]" : `θ=${th}°`),
      energyEv: eBase + ePolar,
      energyKind: "SOC Corr.",
      spinMag: spinMu + (th === 0 ? 0.012 : 0),
      orbDelta: (k1Mev / 25.0) * (1 - th / 90),
      mulliken: null,
      isSoc: true
    });
  });
  // Azimuthal x-y scan points (theta = 90) every 30 deg across 0..180
  const s1 = 1.0, polarAt90 = (k1Mev * s1 + k2Mev * s1) * 1e-3;
  [0, 15, 30, 45, 60, 90, 120, 150].forEach(ph => {
    const pr = (ph * Math.PI) / 180;
    const eAz = (k6Uev * 0.5 * (1 + Math.cos(6 * pr + pAzShift))) * 1e-6;
    pts.push({
      id: `pt_${MAE_STATE.nextId++}`,
      label: `${name}_xy_p${ph}`,
      theta: 90, phi: ph, dirLabel: ph === 0 ? "[100]" : (ph === 90 ? "[010]" : `φ=${ph}°`),
      energyEv: eBase + polarAt90 + eAz,
      energyKind: "SOC Corr.",
      spinMag: spinMu,
      orbDelta: 0.02,
      mulliken: null,
      isSoc: true
    });
  });
  return pts;
}

function loadMaeDemoPreset(keyOverride = null) {
  const sel = document.getElementById("mae-demo-select");
  const key = keyOverride || sel?.value || "janus_efield_doping";
  if (sel && keyOverride) sel.value = keyOverride;
  MAE_STATE.series = [];

  if (key === "janus_efield_doping") {
    // Reproduces the 2x3 figure (+1.0 V/A vs -1.0 V/A across 0, 0.1, 0.2, 0.3 f.u.^-1)
    const levels = [
      { d: 0.0, lbl: "0 f.u.⁻¹",   k1p: 0.055, k2p: 0.005, k6p: 2.3,  k1m: 0.072, k2m: 0.008, k6m: 2.7,  sp: 2.98 },
      { d: 0.1, lbl: "0.1 f.u.⁻¹", k1p: 0.23,  k2p: 0.02,  k6p: 7.0,  k1m: 0.36,  k2m: 0.03,  k6m: 8.3,  sp: 3.12 },
      { d: 0.2, lbl: "0.2 f.u.⁻¹", k1p: 1.08,  k2p: 0.10,  k6p: 16.2, k1m: 1.24,  k2m: 0.11,  k6m: 19.0, sp: 3.24 },
      { d: 0.3, lbl: "0.3 f.u.⁻¹", k1p: 2.28,  k2p: 0.19,  k6p: 28.9, k1m: 2.64,  k2m: 0.21,  k6m: 33.4, sp: 3.38 }
    ];
    const hexVec = [[3.68, 0, 0], [-1.84, 3.187, 0], [0, 0, 22.0]];
    const hexAtoms = [
      { element: "Mn", x: 0.3333, y: 0.6667, z: 0.45, spin: 3.1 },
      { element: "Mn", x: 0.6667, y: 0.3333, z: 0.55, spin: 3.1 },
      { element: "Se", x: 0.3333, y: 0.6667, z: 0.61, spin: 0.0 }
    ];
    levels.forEach(lv => {
      const idP = `mae_${MAE_STATE.nextId++}`;
      MAE_STATE.series.push({
        id: idP, name: `1 V/Å, ${lv.lbl}`, shortTag: String(lv.d || "0"),
        group: "A", xVal: lv.d, checked: true, efield: 1.0, isDemo: true,
        zFu: 1, areaA2: 11.73, thickNm: 0.68, nAtoms: 6, vectors: hexVec, atoms: hexAtoms,
        points: _maeBuildSyntheticHexPoints(`+1V_${lv.d}`, -4120.5 - lv.d * 1.2, lv.k1p, lv.k2p, lv.k6p, lv.sp, { azPhaseRad: 0 })
      });
    });
    levels.forEach(lv => {
      const idM = `mae_${MAE_STATE.nextId++}`;
      MAE_STATE.series.push({
        id: idM, name: `-1 V/Å, ${lv.lbl}`, shortTag: String(lv.d || "0"),
        group: "B", xVal: lv.d, checked: true, efield: -1.0, isDemo: true,
        zFu: 1, areaA2: 11.73, thickNm: 0.68, nAtoms: 6, vectors: hexVec, atoms: hexAtoms,
        points: _maeBuildSyntheticHexPoints(`-1V_${lv.d}`, -4120.4 - lv.d * 1.2, lv.k1m, lv.k2m, lv.k6m, lv.sp + 0.04, { azPhaseRad: 0 })
      });
    });
    MAE_STATE.activeSeriesId = MAE_STATE.series[3].id;
  } else if (key === "efield_vcma_switch") {
    // E-field VCMA Sweep switching between PMA (E < 0) and IMA (E > 0.3)
    const fields = [-1.0, -0.5, 0.0, 0.5, 1.0];
    fields.forEach((ef, idx) => {
      const maeMev = 0.38 - 0.62 * ef + 0.06 * ef * ef; // passes zero near +0.65 V/A
      const sid = `mae_${MAE_STATE.nextId++}`;
      MAE_STATE.series.push({
        id: sid, name: `${ef >= 0 && ef !== 0 ? "+" : ""}${ef.toFixed(1)} V/Å`,
        shortTag: `${ef.toFixed(1)}`,
        group: ef < 0 ? "B" : "A", xVal: ef, checked: true, efield: ef, isDemo: true,
        zFu: 1, areaA2: 8.21, thickNm: 0.43, nAtoms: 5,
        vectors: [[2.866, 0, 0], [0, 2.866, 0], [0, 0, 18.0]],
        atoms: [{ element: "Fe", x: 0, y: 0, z: 0.45, spin: 2.65 }],
        points: [
          { id: `pt_${MAE_STATE.nextId++}`, label: `E=${ef}_001`, theta: 0, phi: 0, dirLabel: "[001]", energyEv: -3890.0 - ef * 0.015, energyKind: "Finite-Basis Corr.", spinMag: 2.68, isSoc: true },
          { id: `pt_${MAE_STATE.nextId++}`, label: `E=${ef}_45`,  theta: 45, phi: 0, dirLabel: "θ=45°", energyEv: -3890.0 - ef * 0.015 + 0.5 * maeMev * 1e-3, energyKind: "Finite-Basis Corr.", spinMag: 2.67, isSoc: true },
          { id: `pt_${MAE_STATE.nextId++}`, label: `E=${ef}_100`, theta: 90, phi: 0, dirLabel: "[100]", energyEv: -3890.0 - ef * 0.015 + maeMev * 1e-3, energyKind: "Finite-Basis Corr.", spinMag: 2.65, isSoc: true },
          { id: `pt_${MAE_STATE.nextId++}`, label: `E=${ef}_110`, theta: 90, phi: 45, dirLabel: "[110]", energyEv: -3890.0 - ef * 0.015 + maeMev * 1e-3 + 1.8e-5, energyKind: "Finite-Basis Corr.", spinMag: 2.65, isSoc: true }
        ]
      });
      if (idx === 0) MAE_STATE.activeSeriesId = sid;
    });
  } else if (key === "single_case_fegt") {
    const sid = `mae_${MAE_STATE.nextId++}`;
    MAE_STATE.series.push({
      id: sid, name: "Fe3GeTe2 Monolayer (0 V/Å)", shortTag: "FGT",
      group: "A", xVal: 0, checked: true, efield: 0, isDemo: true,
      zFu: 1, areaA2: 13.82, thickNm: 0.72, nAtoms: 6,
      vectors: [[3.995, 0, 0], [-1.9975, 3.4598, 0], [0, 0, 20.0]],
      atoms: [
        { element: "Fe", x: 0.3333, y: 0.6667, z: 0.44, spin: 2.3 },
        { element: "Fe", x: 0.3333, y: 0.6667, z: 0.56, spin: 2.3 },
        { element: "Fe", x: 0.6667, y: 0.3333, z: 0.50, spin: 1.5 }
      ],
      points: _maeBuildSyntheticHexPoints("FGT", -5420.12, 1.85, 0.24, 14.5, 6.10)
    });
    MAE_STATE.activeSeriesId = sid;
  } else if (key === "tetragonal_l10_fept") {
    const sid = `mae_${MAE_STATE.nextId++}`;
    const e0 = -2840.500;
    const k1 = 2.82, k2 = 0.34, kp4 = 120.0; // meV/f.u. + 120 ueV in-plane C4
    const pts = [];
    [0, 30, 45, 60, 90].forEach(th => {
      const s = Math.sin((th * Math.PI) / 180);
      pts.push({
        id: `pt_${MAE_STATE.nextId++}`, label: `FePt_t${th}`, theta: th, phi: 0,
        dirLabel: th === 0 ? "[001]" : (th === 90 ? "[100]" : `θ=${th}°`),
        energyEv: e0 + (k1 * s * s + k2 * Math.pow(s, 4)) * 1e-3, energyKind: "SOC Corr.", spinMag: 3.18, isSoc: true
      });
    });
    [0, 15, 30, 45, 60, 90].forEach(ph => {
      const pr = (ph * Math.PI) / 180;
      pts.push({
        id: `pt_${MAE_STATE.nextId++}`, label: `FePt_p${ph}`, theta: 90, phi: ph,
        dirLabel: ph === 0 ? "[100]" : (ph === 45 ? "[110]" : `φ=${ph}°`),
        energyEv: e0 + (k1 + k2) * 1e-3 + (kp4 * 0.5 * (1 - Math.cos(4 * pr))) * 1e-6,
        energyKind: "SOC Corr.", spinMag: 3.15, isSoc: true
      });
    });
    MAE_STATE.series.push({
      id: sid, name: "L1₀-FePt Bulk (P4/mmm)", shortTag: "FePt",
      group: "A", xVal: 0, checked: true, efield: null, isDemo: true,
      zFu: 1, areaA2: 14.84, thickNm: 0.371, nAtoms: 2,
      vectors: [[3.852, 0, 0], [0, 3.852, 0], [0, 0, 3.713]],
      atoms: [{ element: "Fe", x: 0, y: 0, z: 0, spin: 2.9 }, { element: "Pt", x: 0.5, y: 0.5, z: 0.5, spin: 0.34 }],
      points: pts
    });
    MAE_STATE.activeSeriesId = sid;
  } else if (key === "cubic_bcc_fe") {
    const sid = `mae_${MAE_STATE.nextId++}`;
    const e0 = -1730.400;
    // Cubic K1 = +48 kJ/m3 (~1.42 ueV/atom), K2 = +15 kJ/m3 (~0.44 ueV/atom)
    MAE_STATE.series.push({
      id: sid, name: "BCC Fe (Im-3m)", shortTag: "Fe",
      group: "A", xVal: 0, checked: true, efield: null, isDemo: true,
      zFu: 2, areaA2: 8.217, thickNm: 0.2866, nAtoms: 2,
      vectors: [[2.8665, 0, 0], [0, 2.8665, 0], [0, 0, 2.8665]],
      atoms: [{ element: "Fe", x: 0, y: 0, z: 0, spin: 2.22 }, { element: "Fe", x: 0.5, y: 0.5, z: 0.5, spin: 2.22 }],
      points: [
        { id: `pt_${MAE_STATE.nextId++}`, label: "Fe_[001]", theta: 0, phi: 0, dirLabel: "[001]", energyEv: e0, energyKind: "SOC Corr.", spinMag: 4.44, isSoc: true },
        { id: `pt_${MAE_STATE.nextId++}`, label: "Fe_[100]", theta: 90, phi: 0, dirLabel: "[100]", energyEv: e0, energyKind: "SOC Corr.", spinMag: 4.44, isSoc: true },
        { id: `pt_${MAE_STATE.nextId++}`, label: "Fe_[110]", theta: 90, phi: 45, dirLabel: "[110]", energyEv: e0 + 0.0000018, energyKind: "SOC Corr.", spinMag: 4.44, isSoc: true },
        { id: `pt_${MAE_STATE.nextId++}`, label: "Fe_[111]", theta: 54.736, phi: 45, dirLabel: "[111]", energyEv: e0 + 0.0000026, energyKind: "SOC Corr.", spinMag: 4.44, isSoc: true }
      ]
    });
    MAE_STATE.activeSeriesId = sid;
  }

  // Ensure appropriate model selector for Cubic vs Hexagonal/Tetragonal demo
  const modSel = document.getElementById("mae-model");
  if (modSel) {
    if (key === "cubic_bcc_fe") modSel.value = "cubic";
    else if (key === "tetragonal_l10_fept") modSel.value = "tetragonal";
    else modSel.value = "auto";
  }
  syncSidebarGeometryFromActiveSeries();
  recomputeAndRenderMae();
}
window.loadMaeDemoPreset = loadMaeDemoPreset;

function syncSidebarGeometryFromActiveSeries() {
  const s = _maeGetActiveSeries();
  if (!s) return;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && Number.isFinite(v)) el.value = String(v); };
  setVal("mae-z-fu", s.zFu);
  setVal("mae-area-a2", Number(s.areaA2.toFixed(2)));
  setVal("mae-thick-nm", Number(s.thickNm.toFixed(3)));
}

// ============================================================================
// 3. Symmetry-Adapted Least-Squares Fitting, Dipole Sum & VCMA Solver
// ============================================================================

function _maeSolveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp;
    const div = Math.abs(M[col][col]) > 1e-12 ? M[col][col] : 1e-12;
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / div;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) sum -= M[r][c] * x[c];
    x[r] = sum / (Math.abs(M[r][r]) > 1e-12 ? M[r][r] : 1e-12);
  }
  return x;
}

function _maeRidgeLeastSquares(rowsX, yVec, ridge = 1e-7) {
  const nFeat = rowsX[0].length;
  const ATA = Array.from({ length: nFeat }, () => new Array(nFeat).fill(0));
  const ATb = new Array(nFeat).fill(0);
  for (let r = 0; r < rowsX.length; r++) {
    const xr = rowsX[r], yv = yVec[r];
    for (let i = 0; i < nFeat; i++) {
      ATb[i] += xr[i] * yv;
      for (let j = 0; j < nFeat; j++) ATA[i][j] += xr[i] * xr[j];
    }
  }
  for (let i = 0; i < nFeat; i++) ATA[i][i] += (i === 0 ? 1e-10 : ridge);
  return _maeSolveLinearSystem(ATA, ATb);
}

function _maeInferModelForSeries(ser, userModel) {
  if (userModel && userModel !== "auto") return userModel;
  if (ser.vectors && ser.vectors.length === 3) {
    const [v0, v1, v2] = ser.vectors;
    const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    const norm = a => Math.hypot(a[0], a[1], a[2]) || 1;
    const a = norm(v0), b = norm(v1), c = norm(v2);
    const gamma = Math.acos(Math.max(-1, Math.min(1, dot(v0, v1) / (a * b)))) * 180 / Math.PI;
    if (Math.abs(gamma - 120) < 2.0 && Math.abs(a - b) < 0.05) return "hex_polar";
    if (Math.abs(a - b) < 0.05 && Math.abs(b - c) < 0.05 && Math.abs(gamma - 90) < 2.0) return "cubic";
    if (Math.abs(a - b) < 0.05 && Math.abs(gamma - 90) < 2.0) return "tetragonal";
  }
  return "hex_polar";
}

function _maeComputeDipoleShapeEv(ser) {
  // Exact SI periodic real-space dipole-dipole sum within 28 A cutoff
  // Returns E_dip(90 deg) - E_dip(0 deg) in eV (negative => favors in-plane magnetization!)
  const PRE_EV = 5.36815e-5; // (mu0 * muB^2) / (4pi * 1 A^3 * e) in eV
  const atoms = ser.atoms || [];
  const vecs = ser.vectors;
  const activePts = (ser.points || []).filter(p => p.enabled !== false);
  const srcPts = activePts.length ? activePts : (ser.points || []);
  const meanSpin = Math.max(0.5, srcPts.reduce((s, p) => s + (p.spinMag || 0), 0) / Math.max(1, srcPts.length));

  if (!vecs || !atoms.length) {
    // Continuum thin-film demagnetizing limit: E_shape = -1/2 mu0 Ms^2 V_eff
    const volM3 = (ser.areaA2 || 13.2) * (ser.thickNm || 0.72) * 1e-29;
    const msAm = (meanSpin * 9.2740100783e-24) / Math.max(1e-30, volM3);
    const eJ = -0.5 * (4e-7 * Math.PI) * msAm * msAm * volM3;
    return eJ / 1.602176634e-19;
  }

  const magAtoms = atoms.filter(a => Math.abs(a.spin || 0) > 0.1 || /Fe|Co|Ni|Mn|Cr|V|Gd|Eu|Sm|Tb/i.test(a.element || ""));
  const useAtoms = magAtoms.length ? magAtoms : [atoms[0]];
  const totExplicit = useAtoms.reduce((s, a) => s + Math.abs(a.spin || 0), 0);
  const scaleSp = totExplicit > 0.1 ? meanSpin / totExplicit : 1 / useAtoms.length;
  const cartPos = useAtoms.map(a => ({
    x: (a.x || 0) * vecs[0][0] + (a.y || 0) * vecs[1][0] + (a.z || 0) * vecs[2][0],
    y: (a.x || 0) * vecs[0][1] + (a.y || 0) * vecs[1][1] + (a.z || 0) * vecs[2][1],
    z: (a.x || 0) * vecs[0][2] + (a.y || 0) * vecs[1][2] + (a.z || 0) * vecs[2][2],
    mu: Math.abs(a.spin || 0) > 0.1 ? Math.abs(a.spin) * scaleSp : meanSpin * scaleSp
  }));

  const isSlab = Math.hypot(vecs[2][0], vecs[2][1], vecs[2][2]) > 12.0;
  const n3Lim = isSlab ? 0 : 4;
  const rCut2 = 28 * 28;
  let sumX = 0, sumY = 0, sumZ = 0;

  for (let i = 0; i < cartPos.length; i++) {
    for (let j = 0; j < cartPos.length; j++) {
      const mumu = cartPos[i].mu * cartPos[j].mu;
      for (let n1 = -7; n1 <= 7; n1++) {
        for (let n2 = -7; n2 <= 7; n2++) {
          for (let n3 = -n3Lim; n3 <= n3Lim; n3++) {
            if (i === j && n1 === 0 && n2 === 0 && n3 === 0) continue;
            const rx = cartPos[j].x - cartPos[i].x + n1*vecs[0][0] + n2*vecs[1][0] + n3*vecs[2][0];
            const ry = cartPos[j].y - cartPos[i].y + n1*vecs[0][1] + n2*vecs[1][1] + n3*vecs[2][1];
            const rz = cartPos[j].z - cartPos[i].z + n1*vecs[0][2] + n2*vecs[1][2] + n3*vecs[2][2];
            const r2 = rx*rx + ry*ry + rz*rz;
            if (r2 < 0.8 || r2 > rCut2) continue;
            const r3 = r2 * Math.sqrt(r2), r5 = r3 * r2;
            sumX += mumu * (1 / r3 - (3 * rx * rx) / r5);
            sumY += mumu * (1 / r3 - (3 * ry * ry) / r5);
            sumZ += mumu * (1 / r3 - (3 * rz * rz) / r5);
          }
        }
      }
    }
  }
  const eDipX = 0.5 * PRE_EV * sumX;
  const eDipZ = 0.5 * PRE_EV * sumZ;
  return eDipX - eDipZ; // E_shape(90°) - E_shape(0°), negative = favors IP
}

function _maeHarmonizeSeriesEnergyChannel(pts, energyPref) {
  if (!pts.length || energyPref !== "auto") return null;
  const withMaps = pts.filter(p => p.energyMap && typeof p.energyMap === "object");
  if (!withMaps.length || withMaps.length !== pts.length) return null;
  const keys = [
    ["corrected", "Finite-Basis Corr."],
    ["zeroK", "Est. 0K"],
    ["final", "Final E"],
    ["free", "Free (E−TS)"]
  ];
  for (const [k, label] of keys) {
    if (withMaps.every(p => Number.isFinite(p.energyMap[k]))) {
      withMaps.forEach(p => {
        p.energyEv = p.energyMap[k];
        p.energyKind = label;
      });
      return label;
    }
  }
  return null;
}

function fitMaeSeries(ser, opts) {
  const allPts = ser.points || [];
  const pts = allPts.filter(p => p.enabled !== false);
  if (!pts.length) return null;
  const harmonizedKind = _maeHarmonizeSeriesEnergyChannel(pts, opts.energyPref || "auto");
  const model = _maeInferModelForSeries(ser, opts.model);
  const zFu = Number(document.getElementById("mae-z-fu")?.value) || ser.zFu || 1;
  const areaA2 = Number(document.getElementById("mae-area-a2")?.value) || ser.areaA2 || 13.2;
  const thickNm = Number(document.getElementById("mae-thick-nm")?.value) || ser.thickNm || 0.72;
  const scaleMeta = { zFu, nAtoms: Math.max(1, ser.nAtoms || 6), areaA2, volEffA3: areaA2 * thickNm * 10 };

  const shapeDipEv = opts.includeShape ? _maeComputeDipoleShapeEv(ser) : 0;
  const shapeFullEv = _maeComputeDipoleShapeEv(ser);
  const adjE = (pt) => pt.energyEv + (opts.includeShape ? shapeDipEv * Math.pow(Math.sin((pt.theta * Math.PI) / 180), 2) : 0);

  // Reference baseline energy E0 (custom pinned point, theta ~ 0 point, or global min)
  const customRefPt = ser.customRefPointId ? pts.find(p => p.id === ser.customRefPointId) : null;
  let e0Pt = pts.reduce((best, p) => (!best || Math.abs(p.theta) < Math.abs(best.theta)) ? p : best, null);
  let eMin = Math.min(...pts.map(adjE));
  const eRef = customRefPt ? adjE(customRefPt) : ((opts.refZero === "global_min") ? eMin : adjE(e0Pt));

  let k1Ev = 0, k2Ev = 0, k6Ev = 0, k4Ev = 0, k2pEv = 0;
  let azCoeffs = [0, 0, 0, 0, 0, 0, 0]; // a0, c2, s2, c4, s4, c6, s6

  if (model === "cubic") {
    // Cubic anisotropy E(m) = E0 + K1*(a1^2 a2^2 + a2^2 a3^2 + a3^2 a1^2) + K2*(a1^2 a2^2 a3^2)
    const rowsX = [], yVec = [];
    pts.forEach(p => {
      const tr = p.theta * Math.PI / 180, pr = p.phi * Math.PI / 180;
      const a1 = Math.sin(tr)*Math.cos(pr), a2 = Math.sin(tr)*Math.sin(pr), a3 = Math.cos(tr);
      const q4 = a1*a1*a2*a2 + a2*a2*a3*a3 + a3*a3*a1*a1;
      const q6 = a1*a1*a2*a2*a3*a3;
      rowsX.push([1, q4, q6]);
      yVec.push(adjE(p) - eRef);
    });
    const beta = _maeRidgeLeastSquares(rowsX, yVec, 1e-10);
    k1Ev = beta[1]; k2Ev = beta[2];
    var evalPolarEv = (thDeg, phDeg = 0) => {
      const tr = thDeg * Math.PI / 180, pr = phDeg * Math.PI / 180;
      const a1 = Math.sin(tr)*Math.cos(pr), a2 = Math.sin(tr)*Math.sin(pr), a3 = Math.cos(tr);
      return beta[0] + k1Ev*(a1*a1*a2*a2 + a2*a2*a3*a3 + a3*a3*a1*a1) + k2Ev*(a1*a1*a2*a2*a3*a3);
    };
    var evalAzimEv = (phDeg) => evalPolarEv(90, phDeg);
  } else {
    // 1) Out-of-plane polar curve: E(theta) = b0 + K1*sin^2(theta) + K2*sin^4(theta)
    const polarPts = pts.filter(p => p.theta < 88 || p.theta > 92 || Math.abs(p.phi % 90) < 15 || pts.length <= 4);
    const uniqSin2 = new Set(polarPts.map(p => Math.round(Math.pow(Math.sin(p.theta * Math.PI / 180), 2) * 100)));
    if (uniqSin2.size >= 3) {
      const rowsX = polarPts.map(p => {
        const s2 = Math.pow(Math.sin(p.theta * Math.PI / 180), 2);
        return [1, s2, s2 * s2];
      });
      const yVec = polarPts.map(p => adjE(p) - eRef);
      const beta = _maeRidgeLeastSquares(rowsX, yVec, 1e-9);
      k1Ev = beta[1]; k2Ev = beta[2];
    } else if (uniqSin2.size >= 2) {
      const rowsX = polarPts.map(p => [1, Math.pow(Math.sin(p.theta * Math.PI / 180), 2)]);
      const yVec = polarPts.map(p => adjE(p) - eRef);
      const beta = _maeRidgeLeastSquares(rowsX, yVec, 1e-9);
      k1Ev = beta[1]; k2Ev = 0;
    }

    // 2) In-plane azimuthal scan near theta ~ 90 deg
    const eqPts = pts.filter(p => Math.abs(p.theta - 90) <= 10);
    if (eqPts.length >= 2) {
      const eEqRef = Math.min(...eqPts.map(adjE));
      const yEq = eqPts.map(p => adjE(p) - eEqRef);
      const uniqPhi = new Set(eqPts.map(p => ((Math.round(p.phi) % 180) + 180) % 180));
      if (model === "hex_polar" || eqPts.length >= 6) {
        const use6Only = uniqPhi.size < 6 && model === "hex_polar";
        if (use6Only) {
          const rowsX = eqPts.map(p => {
            const pr = p.phi * Math.PI / 180;
            return [1, Math.cos(6 * pr), Math.sin(6 * pr)];
          });
          const c = _maeRidgeLeastSquares(rowsX, yEq, 1e-10);
          azCoeffs = [c[0], 0, 0, 0, 0, c[1], c[2]];
        } else {
          const rowsX = eqPts.map(p => {
            const pr = p.phi * Math.PI / 180;
            return [1, Math.cos(2*pr), Math.sin(2*pr), Math.cos(4*pr), Math.sin(4*pr), Math.cos(6*pr), Math.sin(6*pr)];
          });
          azCoeffs = _maeRidgeLeastSquares(rowsX, yEq, 1e-8);
        }
      } else if (model === "tetragonal") {
        const rowsX = eqPts.map(p => {
          const pr = p.phi * Math.PI / 180;
          return [1, Math.cos(4 * pr), Math.sin(4 * pr)];
        });
        const c = _maeRidgeLeastSquares(rowsX, yEq, 1e-10);
        azCoeffs = [c[0], 0, 0, c[1], c[2], 0, 0];
      } else {
        const rowsX = eqPts.map(p => {
          const pr = p.phi * Math.PI / 180;
          return [1, Math.cos(2 * pr), Math.sin(2 * pr)];
        });
        const c = _maeRidgeLeastSquares(rowsX, yEq, 1e-10);
        azCoeffs = [c[0], c[1], c[2], 0, 0, 0, 0];
      }
      k2pEv = 2 * Math.hypot(azCoeffs[1], azCoeffs[2]);
      k4Ev  = 2 * Math.hypot(azCoeffs[3], azCoeffs[4]);
      k6Ev  = 2 * Math.hypot(azCoeffs[5], azCoeffs[6]);
    }
    var evalPolarEv = (thDeg, phDeg = 90) => {
      const s2 = Math.pow(Math.sin(thDeg * Math.PI / 180), 2);
      return k1Ev * s2 + k2Ev * s2 * s2;
    };
    var evalAzimEv = (phDeg) => {
      const pr = phDeg * Math.PI / 180;
      return azCoeffs[0] + azCoeffs[1]*Math.cos(2*pr) + azCoeffs[2]*Math.sin(2*pr)
        + azCoeffs[3]*Math.cos(4*pr) + azCoeffs[4]*Math.sin(4*pr)
        + azCoeffs[5]*Math.cos(6*pr) + azCoeffs[6]*Math.sin(6*pr);
    };
  }

  // Zero-normalize polar & azimuthal curves robustly
  let azMin = Infinity, azMax = -Infinity;
  for (let ph = 0; ph <= 360; ph += 2) {
    const v = evalAzimEv(ph);
    if (v < azMin) azMin = v;
    if (v > azMax) azMax = v;
  }
  const azDeltaMaxEv = Math.max(0, azMax - azMin);

  let pol0 = evalPolarEv(0), pol90 = evalPolarEv(90);
  let polMin = Infinity, polEasyDeg = 0;
  for (let th = 0; th <= 180; th += 1) {
    const v = evalPolarEv(th);
    if (v < polMin) { polMin = v; polEasyDeg = th; }
  }
  const polZeroOffset = (opts.refZero === "theta0") ? pol0 : (opts.refZero === "ip_zero" ? pol90 : polMin);
  const polarFnEv = (thDeg) => evalPolarEv(thDeg) - polZeroOffset;
  const azimFnEv = (phDeg) => Math.max(0, evalAzimEv(phDeg) - azMin);

  const maeThetaEv = pol90 - pol0;
  const kEffEv = Math.abs(maeThetaEv) + 0.5 * Math.abs(k2Ev);
  const meanSpin = Math.max(0.05, pts.reduce((s, p) => s + (p.spinMag || 0), 0) / pts.length);
  const hkTesla = (2 * Math.abs(maeThetaEv) * 1.602176634e-19) / (meanSpin * 9.2740100783e-24);
  const symOrder = (k6Ev >= Math.max(k4Ev, k2pEv) && k6Ev > 1e-8) ? "6-fold (C₆)"
    : (k4Ev >= k2pEv && k4Ev > 1e-8 ? "4-fold (C₄)" : (k2pEv > 1e-8 ? "2-fold (C₂)" : "Isotropic IP"));
  const easyAxis = Math.abs(maeThetaEv) < 1e-7 && azDeltaMaxEv > 1e-8
    ? (evalAzimEv(0) <= evalAzimEv(45) ? "⟨100⟩ Cubic" : "⟨111⟩ Cubic")
    : (polEasyDeg < 15 ? "[001] OOP (PMA)" : (polEasyDeg > 75 && polEasyDeg < 105 ? "In-Plane (IMA)" : `Canted θ=${polEasyDeg}°`));

  return {
    seriesId: ser.id,
    model,
    scaleMeta,
    k1Ev, k2Ev, k2pEv, k4Ev, k6Ev,
    maeThetaEv, azDeltaMaxEv, shapeDipEv: shapeFullEv,
    polarFnEv, azimFnEv,
    full3dEv: (thDeg, phDeg) => {
      if (model === "cubic") return evalPolarEv(thDeg, phDeg) - polMin;
      const s4 = Math.pow(Math.sin(thDeg * Math.PI / 180), 4);
      return (evalPolarEv(thDeg) - polMin) + s4 * (evalAzimEv(phDeg) - azMin);
    },
    meanSpin, hkTesla, symOrder, easyAxis,
    eRef, refPointId: customRefPt ? customRefPt.id : (opts.refZero === "global_min" ? null : e0Pt?.id || null),
    harmonizedKind, polZeroOffset, azMin
  };
}

function _maeComputeVcmaMetrics(seriesList, fitsMap) {
  const act = _maeGetActiveSeries();
  let withE = seriesList
    .filter(s => s.efield !== null && Number.isFinite(s.efield) && fitsMap.has(s.id))
    .map(s => {
      const f = fitsMap.get(s.id);
      const ksMjM2 = MAE_UNIT_META.mj_m2.fromEv(f.maeThetaEv, f.scaleMeta);
      return { e: s.efield, xVal: s.xVal, ksMjM2, maeEv: f.maeThetaEv, name: s.name };
    });
  if (withE.length < 2) return null;
  // If duplicate E-fields exist at distinct xVal (e.g. +-1 V/A across doping levels), restrict VCMA fit to active xVal!
  const byE = new Set(withE.map(w => w.e.toFixed(4)));
  if (act && withE.length > byE.size) {
    const sameX = withE.filter(w => Math.abs((w.xVal || 0) - (act.xVal || 0)) < 1e-6);
    if (new Set(sameX.map(w => w.e.toFixed(4))).size >= 2) withE = sameX;
  }
  const uniqueE = new Set(withE.map(w => w.e.toFixed(4)));
  if (uniqueE.size < 2) return null;
  const rowsX = withE.map(w => [1, w.e]);
  const yVec = withE.map(w => w.ksMjM2);
  const [intercept, slopeMjPerVA] = _maeRidgeLeastSquares(rowsX, yVec, 1e-12);
  const xiFjVm = slopeMjPerVA * 100;
  const rawSwitch = Math.abs(slopeMjPerVA) > 1e-9 ? -intercept / slopeMjPerVA : null;
  const eSwitch = (rawSwitch !== null && Math.abs(rawSwitch) <= 5.0) ? rawSwitch : null;
  return { xiFjVm, slopeMjPerVA, intercept, eSwitch, points: withE };
}

function recomputeAndRenderMae() {
  const opts = {
    model: document.getElementById("mae-model")?.value || "auto",
    energyPref: document.getElementById("mae-energy-type")?.value || "auto",
    includeShape: Boolean(document.getElementById("mae-include-shape")?.checked),
    refZero: document.getElementById("mae-ref-zero")?.value || "theta0"
  };
  MAE_STATE.fits.clear();
  MAE_STATE.series.forEach(s => {
    const f = fitMaeSeries(s, opts);
    if (f) MAE_STATE.fits.set(s.id, f);
  });
  renderMaeAll();
}
window.recomputeAndRenderMae = recomputeAndRenderMae;

// ============================================================================
// 4. Series Manager Controls & UI Tables
// ============================================================================

function _maeGetActiveSeries() {
  return MAE_STATE.series.find(s => s.id === MAE_STATE.activeSeriesId) || MAE_STATE.series[0] || null;
}

function _maeGetUnits() {
  const pk = document.getElementById("mae-polar-unit")?.value || "mev_fu";
  const ak = document.getElementById("mae-azim-unit")?.value || "uev_fu";
  return { polar: MAE_UNIT_META[pk] || MAE_UNIT_META.mev_fu, azim: MAE_UNIT_META[ak] || MAE_UNIT_META.uev_fu };
}

function renderMaeSeriesList() {
  const el = document.getElementById("mae-series-list");
  const cntEl = document.getElementById("mae-series-count");
  if (cntEl) cntEl.textContent = String(MAE_STATE.series.length);
  if (!el) return;
  if (!MAE_STATE.series.length) {
    el.innerHTML = '<div style="font-size:11px; color:#64748b; padding:6px 2px;">Load CASTEP files/folder or select a Demo.</div>';
    return;
  }
  const act = _maeGetActiveSeries();
  el.innerHTML = MAE_STATE.series.map(s => {
    const isAct = act && act.id === s.id;
    return `
      <div class="mae-series-row ${isAct ? "xrd-case-active" : ""}">
        <input type="checkbox" ${s.checked ? "checked" : ""} onchange="toggleMaeSeriesChecked('${s.id}', this.checked)" title="Show/hide in plots" />
        <div class="xrd-case-meta" onclick="setMaeActiveSeries('${s.id}')">
          <span class="xrd-case-name" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</span>
          <span class="xrd-case-sub">${s.points.length} pts${s.efield !== null ? ` · E=${s.efield} V/Å` : ""}</span>
        </div>
        <button type="button" class="mae-grp-btn ${s.group === "B" ? "grp-b" : ""}" onclick="toggleMaeSeriesGroup('${s.id}')" title="Toggle Panel Group A (Solid) / B (Dotted)">
          ${s.group === "B" ? "Grp B" : "Grp A"}
        </button>
        <input type="number" class="xrd-case-x-inp" value="${s.xVal}" step="any" onchange="updateMaeSeriesXVal('${s.id}', this.value)" title="Sweep Parameter X" />
        <button type="button" class="xrd-case-del" onclick="deleteMaeSeries('${s.id}')" title="Remove condition">✕</button>
      </div>`;
  }).join("");
}

function setMaeActiveSeries(id) {
  MAE_STATE.activeSeriesId = id;
  syncSidebarGeometryFromActiveSeries();
  renderMaeAll();
}
window.setMaeActiveSeries = setMaeActiveSeries;

function toggleMaeSeriesChecked(id, checked) {
  const s = MAE_STATE.series.find(x => x.id === id);
  if (s) s.checked = Boolean(checked);
  renderMaeAll();
}
window.toggleMaeSeriesChecked = toggleMaeSeriesChecked;

function toggleMaeSeriesGroup(id) {
  const s = MAE_STATE.series.find(x => x.id === id);
  if (s) s.group = s.group === "B" ? "A" : "B";
  renderMaeAll();
}
window.toggleMaeSeriesGroup = toggleMaeSeriesGroup;

function updateMaeSeriesXVal(id, raw) {
  const s = MAE_STATE.series.find(x => x.id === id);
  const v = parseFloat(raw);
  if (s && Number.isFinite(v)) { s.xVal = v; renderMaeAll(); }
}
window.updateMaeSeriesXVal = updateMaeSeriesXVal;

function deleteMaeSeries(id) {
  MAE_STATE.series = MAE_STATE.series.filter(x => x.id !== id);
  if (MAE_STATE.activeSeriesId === id) MAE_STATE.activeSeriesId = MAE_STATE.series[0]?.id || null;
  recomputeAndRenderMae();
}
window.deleteMaeSeries = deleteMaeSeries;

function setAllMaeSeriesChecked(val) {
  MAE_STATE.series.forEach(s => { s.checked = Boolean(val); });
  renderMaeAll();
}
window.setAllMaeSeriesChecked = setAllMaeSeriesChecked;

function autoSplitMaeGroupsBySign() {
  MAE_STATE.series.forEach(s => {
    const refVal = s.efield !== null ? s.efield : s.xVal;
    s.group = refVal < 0 ? "B" : "A";
  });
  renderMaeAll();
}
window.autoSplitMaeGroupsBySign = autoSplitMaeGroupsBySign;

function sortMaeSeriesByParam() {
  MAE_STATE.series.sort((a, b) => (a.xVal || 0) - (b.xVal || 0));
  renderMaeAll();
}
window.sortMaeSeriesByParam = sortMaeSeriesByParam;

function mergeCheckedMaeSeries() {
  const checked = MAE_STATE.series.filter(s => s.checked);
  if (checked.length < 2) {
    if (typeof showToast === "function") showToast("Select (check) at least 2 conditions to merge into one MAE orientation set.", "warning");
    return;
  }
  const primary = checked[0];
  const mergedPts = [];
  checked.forEach(s => {
    s.points.forEach(p => mergedPts.push({ ...p }));
  });
  primary.points = mergedPts;
  primary.isDemo = false;
  if (checked.every(s => !s.name.includes("Merged"))) {
    primary.name = `${primary.name} (+${checked.length - 1} merged)`;
  }
  const removeIds = new Set(checked.slice(1).map(s => s.id));
  MAE_STATE.series = MAE_STATE.series.filter(s => !removeIds.has(s.id));
  MAE_STATE.activeSeriesId = primary.id;
  recomputeAndRenderMae();
  if (typeof showToast === "function") showToast(`🔗 Merged ${checked.length} conditions (${mergedPts.length} orientations) into "${primary.name}".`, "success");
}
window.mergeCheckedMaeSeries = mergeCheckedMaeSeries;

function clearMaeData() {
  MAE_STATE.series = [];
  MAE_STATE.fits.clear();
  MAE_STATE.activeSeriesId = null;
  const ro = document.getElementById("mae-plot-readout");
  if (ro) ro.textContent = "Hover over any polar rosette or angular curve to inspect θ, φ, MAE(θ), ΔE(φ), and anisotropy constants.";
  renderMaeAll();
}
window.clearMaeData = clearMaeData;

function _maeUpdateDiagnosticBanner() {
  const el = document.getElementById("mae-diagnostic-banner");
  if (!el) return;
  const act = _maeGetActiveSeries();
  if (!act) { el.style.display = "none"; return; }
  const allPts = act.points || [];
  const anySoc = allPts.some(p => p.isSoc);
  if (allPts.length < 2) {
    const noSocMsg = !anySoc
      ? `<strong>Spin-Orbit Coupling is OFF</strong> in this run (<em>without SOC, DFT total energy is invariant under spin rotation so SOC MAE = 0</em>). `
      : "";
    el.style.display = "block";
    el.innerHTML = `⚠️ <strong>Single CASTEP Run Detected (${allPts.length} point in "${escapeHtml(act.name)}")</strong>: ${noSocMsg}Computing directional <code>MAE(θ, φ) = E(θ, φ) − E₀</code> requires <strong>≥ 2 magnetization directions</strong> (e.g. <code>[001]</code> vs <code>[100]</code> with <code>spin_orbit_coupling : true</code>). Upload a parent folder with orientation subfolders, add another orientation folder using <em>"Add as Orientation to Active Case"</em> / click <strong>🔗 Merge</strong>, or check <strong>⚛️ Shape MAE</strong> / <strong>+ Shape E_dip</strong> for magnetostatic dipolar anisotropy from this structure alone.`;
  } else if (!anySoc) {
    el.style.display = "block";
    el.innerHTML = `ℹ️ <strong>No Spin-Orbit Coupling detected (<code>SOC: OFF</code>)</strong> in "${escapeHtml(act.name)}": Enable <code>spin_orbit_coupling : true</code> in CASTEP for magnetocrystalline MAE. Extracted energy &amp; dipolar shape anisotropy <code>E_dip</code> remain active.`;
  } else {
    el.style.display = "none";
  }
}

function renderMaeKpis() {
  const act = _maeGetActiveSeries();
  const fit = act ? MAE_STATE.fits.get(act.id) : null;
  const units = _maeGetUnits();
  const setHtml = (id, h) => { const el = document.getElementById(id); if (el) el.innerHTML = h; };

  if (!act || !fit) {
    setHtml("mae-kpi-easy", "—");
    setHtml("mae-kpi-easy-rows", "Load CASTEP MAE files or choose a Benchmark Demo.");
    setHtml("mae-kpi-polar", "—");
    setHtml("mae-kpi-polar-rows", "Out-of-plane MAE = E(90°) − E(0°), K₁, K₂.");
    setHtml("mae-kpi-azim", "—");
    setHtml("mae-kpi-azim-rows", "Azimuthal barrier ΔE(φ), C_n & H_k.");
    setHtml("mae-kpi-vcma", "—");
    setHtml("mae-kpi-vcma-rows", "VCMA ξ, dipolar E_shape & Δ = KV/k_BT.");
    return;
  }

  const polV = units.polar.fromEv(fit.maeThetaEv, fit.scaleMeta);
  const k1V = units.polar.fromEv(fit.k1Ev, fit.scaleMeta);
  const k2V = units.polar.fromEv(fit.k2Ev, fit.scaleMeta);
  const azV = units.azim.fromEv(fit.azDeltaMaxEv, fit.scaleMeta);
  const ksMj = MAE_UNIT_META.mj_m2.fromEv(fit.maeThetaEv, fit.scaleMeta);

  setHtml("mae-kpi-easy", escapeHtml(fit.easyAxis));
  setHtml("mae-kpi-easy-rows", `
    <div>Condition: <strong>${escapeHtml(act.name)}</strong></div>
    <div>Spin M_tot = <strong>${fit.meanSpin.toFixed(2)} μ_B</strong> · ${fit.model}</div>
  `);

  setHtml("mae-kpi-polar", `${polV >= 0 ? "+" : ""}${polV.toFixed(3)} <span class="tr-unit">${units.polar.label}</span>`);
  setHtml("mae-kpi-polar-rows", `
    <div>K₁ = <strong>${k1V.toFixed(3)}</strong>, K₂ = <strong>${k2V.toFixed(3)} ${units.polar.label}</strong></div>
    <div>K_s = <strong>${ksMj.toFixed(3)} mJ/m²</strong></div>
  `);

  setHtml("mae-kpi-azim", `${azV.toFixed(2)} <span class="tr-unit">${units.azim.label}</span>`);
  setHtml("mae-kpi-azim-rows", `
    <div>In-Plane Symmetry: <strong>${escapeHtml(fit.symOrder)}</strong></div>
    <div>Anisotropy Field μ₀H_k = <strong>${fit.hkTesla.toFixed(2)} T</strong></div>
  `);

  const vcma = _maeComputeVcmaMetrics(MAE_STATE.series, MAE_STATE.fits);
  const shapePol = units.polar.fromEv(fit.shapeDipEv, fit.scaleMeta);
  const tempK = Math.max(1, parseFloat(document.getElementById("mae-temp-k")?.value) || 300);
  // 10 nm lateral nanodisk thermal stability Delta = K_eff * Area / (k_B * T)
  const kB = 1.380649e-23;
  const diskAreaM2 = Math.PI * Math.pow(5e-9, 2); // 10 nm diameter MRAM bit
  const delta10nm = Math.abs(ksMj * 1e-3 * diskAreaM2) / (kB * tempK);

  if (vcma) {
    setHtml("mae-kpi-vcma", `ξ = ${vcma.xiFjVm >= 0 ? "+" : ""}${vcma.xiFjVm.toFixed(1)} <span class="tr-unit">fJ/(V·m)</span>`);
    setHtml("mae-kpi-vcma-rows", `
      <div>Shape E_dip: <strong>${shapePol.toFixed(3)} ${units.polar.label}</strong></div>
      <div>${vcma.eSwitch !== null ? `Switch E_c = <strong>${vcma.eSwitch.toFixed(2)} V/Å</strong>` : `Δ₁₀ₙₘ(${tempK}K) = ${delta10nm.toFixed(1)}`}</div>
    `);
  } else {
    setHtml("mae-kpi-vcma", `E_dip = ${shapePol.toFixed(3)} <span class="tr-unit">${units.polar.label}</span>`);
    setHtml("mae-kpi-vcma-rows", `
      <div>Thermal Δ (10 nm @ ${tempK}K) = <strong>${delta10nm.toFixed(1)}</strong></div>
      <div>${delta10nm >= 60 ? "✓ Thermally stable (>60)" : "Below 60 k_BT @ 10 nm"}</div>
    `);
  }
}

function renderMaeTables() {
  const sBody = document.getElementById("mae-series-tbody");
  const sBadge = document.getElementById("mae-series-table-badge");
  const units = _maeGetUnits();
  if (sBadge) sBadge.textContent = `${MAE_STATE.series.length} condition${MAE_STATE.series.length === 1 ? "" : "s"}`;

  if (sBody) {
    if (!MAE_STATE.series.length) {
      sBody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:14px; color:#64748b;">Load CASTEP outputs or a Demo dataset to inspect fitted K₁, K₂, K_s, and multi-field trends.</td></tr>';
    } else {
      sBody.innerHTML = MAE_STATE.series.map(s => {
        const f = MAE_STATE.fits.get(s.id);
        if (!f) return "";
        const maeP = units.polar.fromEv(f.maeThetaEv, f.scaleMeta);
        const azM = units.azim.fromEv(f.azDeltaMaxEv, f.scaleMeta);
        const k1 = units.polar.fromEv(f.k1Ev, f.scaleMeta);
        const k2 = units.polar.fromEv(f.k2Ev, f.scaleMeta);
        const ks = MAE_UNIT_META.mj_m2.fromEv(f.maeThetaEv, f.scaleMeta);
        return `
          <tr style="${s.id === MAE_STATE.activeSeriesId ? "background:var(--primary-tint);" : ""}" onclick="setMaeActiveSeries('${s.id}')">
            <td style="font-weight:700;">${escapeHtml(s.name)}</td>
            <td><span class="xrd-status-pill ${s.group === "B" ? "xrd-status-strong" : "xrd-status-allowed"}">${s.group === "B" ? "B (dot)" : "A (solid)"}</span></td>
            <td>${s.xVal}</td>
            <td>${s.points.length}</td>
            <td style="font-weight:700;">${escapeHtml(f.easyAxis)}</td>
            <td style="font-weight:700; color:${maeP >= 0 ? "#0f766e" : "#be185d"};">${maeP.toFixed(3)} ${units.polar.label}</td>
            <td>${azM.toFixed(2)} ${units.azim.label}</td>
            <td>${k1.toFixed(3)}</td>
            <td>${k2.toFixed(3)}</td>
            <td>${ks.toFixed(3)}</td>
            <td>${f.meanSpin.toFixed(2)}</td>
            <td>${f.hkTesla.toFixed(2)}</td>
          </tr>`;
      }).join("");
    }
  }

  const pBody = document.getElementById("mae-points-tbody");
  const pBadge = document.getElementById("mae-pts-count");
  const statusBadge = document.getElementById("mae-auto-status-badge");
  const filterMode = MAE_STATE.pointsFilter || document.getElementById("mae-pts-filter")?.value || "all";
  const fSel = document.getElementById("mae-pts-filter");
  if (fSel) fSel.value = filterMode;
  const deHdr = document.getElementById("mae-de-hdr");
  if (deHdr) deHdr.textContent = `ΔE (${units.polar.label})`;
  const allPts = [];
  MAE_STATE.series.forEach(s => {
    const f = MAE_STATE.fits.get(s.id);
    s.points.forEach(p => allPts.push({ s, f, p }));
  });
  const shownPts = (filterMode === "active" && MAE_STATE.activeSeriesId)
    ? allPts.filter(item => item.s.id === MAE_STATE.activeSeriesId)
    : allPts;

  if (pBadge) pBadge.textContent = `${shownPts.length}${filterMode === "active" && allPts.length !== shownPts.length ? `/${allPts.length}` : ""} point${allPts.length === 1 ? "" : "s"}`;
  if (statusBadge) {
    if (!allPts.length) {
      statusBadge.textContent = "Auto: 0 · Review: 0";
      statusBadge.style.background = "#f1f5f9";
      statusBadge.style.color = "#334155";
    } else {
      const nReview = allPts.filter(({ p }) => p.angleSource === "default" || p.confidence === "low" || p.scfConverged === false).length;
      const nMuted = allPts.filter(({ p }) => p.enabled === false).length;
      const nAuto = allPts.length - nReview;
      const actFit = _maeGetActiveSeries() ? MAE_STATE.fits.get(_maeGetActiveSeries().id) : null;
      const harmNote = actFit?.harmonizedKind ? ` · ${actFit.harmonizedKind}` : "";
      if (nReview > 0) {
        statusBadge.textContent = `Auto: ${nAuto} · Review: ${nReview}${nMuted ? ` · ${nMuted} muted` : ""}${harmNote}`;
        statusBadge.style.background = "#fef3c7";
        statusBadge.style.color = "#92400e";
      } else {
        statusBadge.textContent = `All ${nAuto} auto-detected${nMuted ? ` · ${nMuted} muted` : ""}${harmNote}`;
        statusBadge.style.background = "#ecfdf5";
        statusBadge.style.color = "#047857";
      }
    }
  }

  const presetAxes = ["[001]", "[100]", "[010]", "[110]", "[120]", "[111]"];
  const condOptionsHtml = (curSid) => MAE_STATE.series.map(cs =>
    `<option value="${cs.id}" ${cs.id === curSid ? "selected" : ""}>${escapeHtml(cs.name)}</option>`
  ).join("") + `<option value="__new__">+ New Condition...</option>`;

  if (pBody) {
    if (!shownPts.length) {
      pBody.innerHTML = '<tr><td colspan="11" style="text-align:center; padding:16px; color:#64748b;">No orientation points loaded yet.</td></tr>';
    } else {
      pBody.innerHTML = shownPts.slice(0, 250).map(({ s, f, p }) => {
        const isEnabled = p.enabled !== false;
        const needsReview = p.angleSource === "default" || p.confidence === "low" || p.scfConverged === false;
        const dEv = f ? (p.energyEv - f.eRef) : 0;
        const dDisp = f ? units.polar.fromEv(dEv, f.scaleMeta) : 0;
        const srcText = p.angleSource || (s.isDemo ? "demo" : "auto");
        const srcCls = (p.scfConverged === false) ? "mae-src-err" : (p.angleSource === "default" || p.confidence === "low" ? "mae-src-warn" : "mae-src-ok");
        const isRef = Boolean((s.customRefPointId && s.customRefPointId === p.id) || (!s.customRefPointId && f?.refPointId === p.id));
        const normDir = String(p.dirLabel || "[001]").trim();
        const axisKnown = presetAxes.includes(normDir);
        const axisOpts = [
          ...presetAxes.map(ax => `<option value="${ax}" ${normDir === ax ? "selected" : ""}>${ax}</option>`),
          ...(!axisKnown ? [`<option value="__cur__" selected>${escapeHtml(normDir)}</option>`] : []),
          `<option value="__custom__">Custom [u v w]...</option>`
        ].join("");
        const rowCls = !isEnabled ? "mae-row-muted" : (needsReview ? "mae-row-review" : "");
        return `
          <tr class="${rowCls}">
            <td style="text-align:center;">
              <input type="checkbox" ${isEnabled ? "checked" : ""} onchange="toggleMaePointEnabled('${s.id}','${p.id}',this.checked)" title="Include/exclude this orientation point in MAE fitting & plots" />
            </td>
            <td>
              <div style="font-weight:700; color:#0f172a; line-height:1.25;">${escapeHtml(p.label)}</div>
              <div style="display:flex; gap:3px; flex-wrap:wrap; align-items:center;">
                <span class="mae-src-badge ${srcCls}" title="Auto-detection source${p.rawRelPath ? `: ${escapeHtml(p.rawRelPath)}` : ""}">${p.scfConverged === false ? "⚠ SCF Unconv · " : ""}${escapeHtml(srcText)}</span>
                ${p.energyKind && p.energyKind !== "SOC Corr." ? `<span class="mae-src-badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1;">${escapeHtml(p.energyKind)}</span>` : ""}
              </div>
            </td>
            <td>
              <select class="mae-cond-select" onchange="updateMaePointCondition('${s.id}','${p.id}',this.value)" title="Move orientation point to another Condition">
                ${condOptionsHtml(s.id)}
              </select>
            </td>
            <td><input type="number" class="mae-inline-inp" value="${Number(p.theta.toFixed(2))}" step="1" onchange="updateMaePointField('${s.id}','${p.id}','theta',this.value)" /></td>
            <td><input type="number" class="mae-inline-inp" value="${Number(p.phi.toFixed(2))}" step="5" onchange="updateMaePointField('${s.id}','${p.id}','phi',this.value)" /></td>
            <td>
              <select class="mae-axis-select" onchange="updateMaePointAxis('${s.id}','${p.id}',this.value, this)" title="Select or type crystal [u v w] to compute lattice-exact θ, φ">
                ${axisOpts}
              </select>
            </td>
            <td style="font-variant-numeric:tabular-nums; white-space:nowrap;">
              ${p.energyEv.toFixed(6)}
              <button type="button" class="mae-base-btn ${isRef ? "active" : ""}" onclick="setMaePointAsBaseline('${s.id}','${p.id}')" title="${isRef ? "Current E₀ reference (click to restore auto E₀)" : "Set this orientation as ΔE = 0 baseline (E₀)"}">E₀</button>
            </td>
            <td style="font-weight:700; color:${!isEnabled ? "#94a3b8" : (dDisp >= 0 ? "#0f766e" : "#be185d")}; white-space:nowrap;">
              ${isEnabled ? `${dDisp >= 0 ? "+" : ""}${dDisp.toFixed(4)}` : "excluded"}
            </td>
            <td>${(p.spinMag || 0).toFixed(2)}</td>
            <td>${p.isSoc ? '<span class="xrd-status-pill xrd-status-allowed">SOC</span>' : '<span class="xrd-status-pill xrd-status-extinct">Col</span>'}</td>
            <td><button type="button" class="xrd-case-del" onclick="deleteMaePoint('${s.id}','${p.id}')">✕</button></td>
          </tr>`;
      }).join("");
    }
  }
}

function updateMaePointField(sid, pid, key, rawVal) {
  const s = MAE_STATE.series.find(x => x.id === sid);
  const p = s?.points.find(pt => pt.id === pid);
  const v = parseFloat(rawVal);
  if (p && Number.isFinite(v)) {
    p[key] = key === "phi" ? ((v % 360) + 360) % 360 : v;
    p.angleSource = "manual";
    p.confidence = "high";
    recomputeAndRenderMae();
  }
}
window.updateMaePointField = updateMaePointField;

function toggleMaePointEnabled(sid, pid, checked) {
  const s = MAE_STATE.series.find(x => x.id === sid);
  const p = s?.points.find(pt => pt.id === pid);
  if (!p) return;
  p.enabled = Boolean(checked);
  if (!p.enabled && s.customRefPointId === pid) s.customRefPointId = null;
  recomputeAndRenderMae();
}
window.toggleMaePointEnabled = toggleMaePointEnabled;

function updateMaePointCondition(sid, pid, targetSid) {
  const src = MAE_STATE.series.find(x => x.id === sid);
  const idx = src?.points.findIndex(pt => pt.id === pid) ?? -1;
  if (!src || idx === -1 || targetSid === sid || targetSid === "__cur__") return;
  let dst = null;
  if (targetSid === "__new__") {
    const rawName = typeof prompt === "function" ? prompt("New condition name (e.g. +0.5 V/Å, 0.2 f.u.⁻¹):", `Condition ${MAE_STATE.series.length + 1}`) : null;
    if (!rawName || !rawName.trim()) { renderMaeTables(); return; }
    const newId = `mae_${MAE_STATE.nextId++}`;
    dst = {
      id: newId, name: rawName.trim(), group: src.group, xVal: MAE_STATE.series.length,
      checked: true, efield: src.efield, isDemo: false,
      zFu: src.zFu, areaA2: src.areaA2, thickNm: src.thickNm, nAtoms: src.nAtoms,
      vectors: src.vectors, atoms: src.atoms, points: []
    };
    MAE_STATE.series.push(dst);
  } else {
    dst = MAE_STATE.series.find(x => x.id === targetSid);
  }
  if (!dst) return;
  const [pt] = src.points.splice(idx, 1);
  if (src.customRefPointId === pid) src.customRefPointId = null;
  dst.points.push(pt);
  if (!src.points.length) {
    MAE_STATE.series = MAE_STATE.series.filter(x => x.id !== sid);
  }
  MAE_STATE.activeSeriesId = dst.id;
  recomputeAndRenderMae();
}
window.updateMaePointCondition = updateMaePointCondition;

function updateMaePointAxis(sid, pid, val, selEl) {
  const s = MAE_STATE.series.find(x => x.id === sid);
  const p = s?.points.find(pt => pt.id === pid);
  if (!s || !p || val === "__cur__") return;
  let axisStr = val;
  if (val === "__custom__") {
    axisStr = typeof prompt === "function" ? prompt("Enter crystal axis [u v w] (space/comma separated, e.g. 1 1 0 or 2 -1 0):", p.dirLabel || "1 1 0") : "";
    if (!axisStr) { if (selEl) renderMaeTables(); return; }
  }
  const m = String(axisStr).match(/([+-]?\d+)\s*[,\s]?\s*([+-]?\d+)\s*[,\s]?\s*([+-]?\d+)/);
  if (!m) {
    if (typeof showToast === "function") showToast("Could not parse [u v w] Miller indices. Use 3 integers like [110] or 2 -1 0.", "warning");
    renderMaeTables();
    return;
  }
  const u = parseInt(m[1], 10), v = parseInt(m[2], 10), w = parseInt(m[3], 10);
  const res = _maeMillerToSphericalDeg(u, v, w, s.vectors);
  if (!res) return;
  p.theta = res.theta;
  p.phi = res.phi;
  p.dirLabel = res.dirLabel;
  p.angleSource = "lattice [uvw]";
  p.confidence = "high";
  recomputeAndRenderMae();
}
window.updateMaePointAxis = updateMaePointAxis;

function setMaePointAsBaseline(sid, pid) {
  const s = MAE_STATE.series.find(x => x.id === sid);
  if (!s) return;
  s.customRefPointId = (s.customRefPointId === pid) ? null : pid;
  recomputeAndRenderMae();
}
window.setMaePointAsBaseline = setMaePointAsBaseline;

function setMaePointsFilter(mode) {
  MAE_STATE.pointsFilter = mode === "active" ? "active" : "all";
  renderMaeTables();
}
window.setMaePointsFilter = setMaePointsFilter;

function dedupeAndSortMaePoints(silent = false) {
  let removed = 0;
  MAE_STATE.series.forEach(s => {
    const byAngle = new Map();
    s.points.forEach(p => {
      const thNorm = Math.round(p.theta * 10) / 10;
      const phiNorm = (thNorm < 0.05 || thNorm > 179.95) ? 0 : (((Math.round(p.phi * 10) / 10) % 360 + 360) % 360);
      const key = `${thNorm}_${phiNorm}`;
      const prev = byAngle.get(key);
      if (!prev) {
        byAngle.set(key, p);
      } else {
        // Prefer: converged SOC with highest-confidence angle source over fallback/unconverged duplicates
        const score = pt => (pt.scfConverged !== false ? 10 : 0) + (pt.isSoc ? 5 : 0) + (pt.confidence === "high" ? 3 : 0) + (pt.enabled !== false ? 2 : 0);
        if (score(p) > score(prev)) byAngle.set(key, p);
        removed++;
      }
    });
    s.points = [...byAngle.values()].sort((a, b) => (a.theta - b.theta) || (a.phi - b.phi));
  });
  recomputeAndRenderMae();
  if (!silent && typeof showToast === "function") {
    showToast(removed > 0 ? `🧹 Removed ${removed} duplicate orientation(s) & sorted (θ, φ).` : "✓ Sorted orientations ascending by (θ, φ); no duplicates found.", "success");
  }
  return removed;
}
window.dedupeAndSortMaePoints = dedupeAndSortMaePoints;

function autoResolveMaeOrientations() {
  if (!MAE_STATE.series.length) return;
  const energyPref = document.getElementById("mae-energy-type")?.value || "auto";
  let resolved = 0;
  MAE_STATE.series.forEach(s => {
    s.points.forEach(p => {
      if (p.castepText || p.paramText || p.cellText || p.xsdText || p.rawRelPath) {
        const log = p.castepText && typeof parseCastepOutputLog === "function" ? parseCastepOutputLog(p.castepText) : null;
        if (p.castepText) {
          const eObj = _maeExtractBestEnergy(p.castepText, log, energyPref);
          if (Number.isFinite(eObj.val)) {
            p.energyEv = eObj.val;
            p.energyKind = eObj.kind;
            p.energyMap = eObj.energyMap;
            p.scfConverged = eObj.scfConverged;
          }
        }
        const ang = _maeExtractSpinVectorAndAngles(p.castepText || "", p.paramText || "", p.cellText || "", p.rawRelPath || p.label || "", s.vectors, p.xsdText || "");
        if (ang && (ang.source !== "default" || !p.angleSource || p.angleSource === "default")) {
          p.theta = ang.theta;
          p.phi = ang.phi;
          p.dirLabel = ang.dirLabel;
          p.angleSource = ang.source;
          p.confidence = ang.confidence || "high";
          if (ang.spinVec) p.spinVec = ang.spinVec;
          if (ang.scfMag) p.spinMag = Math.abs(ang.scfMag);
          resolved++;
        }
      } else {
        // Also normalize lattice angles for Miller labels like [110] when vectors change
        const mm = String(p.dirLabel || "").match(/^\[([+-]?\d)([+-]?\d)([+-]?\d)\]$/);
        if (mm && s.vectors) {
          const r = _maeMillerToSphericalDeg(parseInt(mm[1], 10), parseInt(mm[2], 10), parseInt(mm[3], 10), s.vectors);
          if (r) { p.theta = r.theta; p.phi = r.phi; resolved++; }
        }
      }
    });
  });
  const removed = dedupeAndSortMaePoints(true);
  if (typeof showToast === "function") {
    showToast(`🪄 Auto-resolved ${resolved} point(s), harmonized DFT energy channels & cleaned ${removed} duplicate(s).`, "success");
  }
}
window.autoResolveMaeOrientations = autoResolveMaeOrientations;

function autoGroupMaeByMetadata() {
  if (!MAE_STATE.series.length) return;
  const pooled = [];
  const efieldsPerName = new Map();
  MAE_STATE.series.forEach(s => {
    s.points.forEach(p => {
      const cond = (p.castepText || p.paramText || p.cellText || p.rawRelPath)
        ? _maeExtractConditionMeta(p.rawRelPath || p.label || s.name, p.castepText || "", p.paramText || "", p.cellText || "")
        : { condName: s.name, efield: s.efield, xVal: s.xVal };
      pooled.push({ s, p, cond });
      if (cond.efield !== null && Number.isFinite(cond.efield)) {
        if (!efieldsPerName.has(cond.condName)) efieldsPerName.set(cond.condName, new Set());
        efieldsPerName.get(cond.condName).add(cond.efield.toFixed(4));
      }
    });
  });
  if (!pooled.length) return;
  const groups = new Map();
  pooled.forEach(({ s, p, cond }) => {
    const distinctEs = efieldsPerName.get(cond.condName)?.size || 0;
    const hasEf = cond.efield !== null && Number.isFinite(cond.efield);
    const key = (distinctEs > 1 && hasEf)
      ? `${cond.condName} (E=${cond.efield >= 0 && cond.efield !== 0 ? "+" : ""}${cond.efield} V/Å)`
      : cond.condName;
    if (!groups.has(key)) {
      const singleEf = (!hasEf && distinctEs === 1) ? parseFloat([...efieldsPerName.get(cond.condName)][0]) : cond.efield;
      groups.set(key, {
        id: `mae_${MAE_STATE.nextId++}`,
        name: key,
        group: (singleEf !== null && singleEf < 0) ? "B" : "A",
        xVal: Number.isFinite(cond.xVal) ? cond.xVal : (Number.isFinite(singleEf) ? singleEf : groups.size),
        checked: true,
        efield: singleEf,
        isDemo: Boolean(s.isDemo),
        zFu: s.zFu,
        areaA2: s.areaA2,
        thickNm: s.thickNm,
        nAtoms: s.nAtoms,
        vectors: s.vectors,
        atoms: s.atoms,
        points: []
      });
    } else if (hasEf && groups.get(key).efield === null) {
      groups.get(key).efield = cond.efield;
      if (cond.efield < 0) groups.get(key).group = "B";
    }
    groups.get(key).points.push(p);
  });
  MAE_STATE.series = [...groups.values()].sort((a, b) => (a.xVal || 0) - (b.xVal || 0));
  MAE_STATE.activeSeriesId = MAE_STATE.series[0]?.id || null;
  dedupeAndSortMaePoints(true);
  if (typeof showToast === "function") showToast(`⇅ Auto-grouped into ${MAE_STATE.series.length} condition(s) by E-field / folder metadata.`, "success");
}
window.autoGroupMaeByMetadata = autoGroupMaeByMetadata;

function copyMaePointsTableTsv(btnEl) {
  const units = _maeGetUnits();
  const rows = [];
  MAE_STATE.series.forEach(s => {
    const f = MAE_STATE.fits.get(s.id);
    s.points.forEach(p => {
      const dEv = f ? (p.energyEv - f.eRef) : 0;
      const dDisp = f ? units.polar.fromEv(dEv, f.scaleMeta) : 0;
      rows.push([
        p.enabled !== false ? 1 : 0,
        p.label,
        s.name,
        s.efield !== null && Number.isFinite(s.efield) ? s.efield : "",
        Number(p.theta.toFixed(4)),
        Number(p.phi.toFixed(4)),
        p.dirLabel || "",
        p.angleSource || "",
        Number(p.energyEv.toFixed(8)),
        Number(dDisp.toFixed(6)),
        units.polar.label,
        Number((p.spinMag || 0).toFixed(4)),
        p.isSoc ? "SOC" : "Collinear",
        p.scfConverged === false ? "Unconverged" : "Converged"
      ].join("\t"));
    });
  });
  const hdr = ["Use", "File", "Condition", "E_field(V/A)", "Theta(deg)", "Phi(deg)", "Axis", "Source", "E_tot(eV)", `Delta_E(${units.polar.label})`, "Unit", "Spin(muB)", "SOC", "SCF"].join("\t");
  const tsv = [hdr, ...rows].join("\n");
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(tsv).catch(() => {});
  }
  window.__MAE_LAST_POINTS_TSV = tsv;
  if (btnEl) {
    const prev = btnEl.textContent;
    btnEl.textContent = "✓ Copied";
    setTimeout(() => { btnEl.textContent = prev; }, 1400);
  }
  if (typeof showToast === "function") showToast(`📋 Copied ${rows.length} orientation energy rows (TSV).`, "success");
}
window.copyMaePointsTableTsv = copyMaePointsTableTsv;

function deleteMaePoint(sid, pid) {
  const s = MAE_STATE.series.find(x => x.id === sid);
  if (!s) return;
  s.points = s.points.filter(pt => pt.id !== pid);
  if (s.customRefPointId === pid) s.customRefPointId = null;
  if (!s.points.length) MAE_STATE.series = MAE_STATE.series.filter(x => x.id !== sid);
  recomputeAndRenderMae();
}
window.deleteMaePoint = deleteMaePoint;

function renderMaeAll() {
  renderMaeSeriesList();
  const isJobGen = MAE_STATE.subView === "jobgen";
  const tabEl = document.getElementById("tab-mae");
  if (tabEl) tabEl.classList.toggle("mae-jobgen-active", isJobGen);
  const anWrap = document.getElementById("mae-analysis-stage-wrap");
  const jgWrap = document.getElementById("mae-jobgen-stage");
  if (anWrap) anWrap.style.display = isJobGen ? "none" : "";
  if (jgWrap) jgWrap.style.display = isJobGen ? "" : "none";
  if (isJobGen) {
    if (window.MAE_JOBGEN && typeof window.MAE_JOBGEN.render === "function") {
      window.MAE_JOBGEN.render();
    }
    return;
  }
  renderMaeKpis();
  _maeUpdateDiagnosticBanner();
  renderMaeTables();
  renderMaePlotCanvas();
}
window.renderMaeAll = renderMaeAll;

// ============================================================================
// 5. Publication Canvas Renderer (5 Interactive Views + 2x3 Rosettes & 3D)
// ============================================================================

function _maeGetPalette() {
  return ["#5ec8e5", "#1c98c6", "#d88aa4", "#bd3f4d", "#0f766e", "#7c3aed", "#d97706", "#2563eb"];
}

function _maeDrawSciText(ctx, text, x, y) {
  if (typeof drawSciText === "function") drawSciText(ctx, text, x, y);
  else ctx.fillText(String(text || "").replace(/[_{}]/g, ""), x, y);
}

function _maeNiceTicks(lo, hi, n = 5) {
  const span = Math.max(1e-9, hi - lo);
  const raw = span / Math.max(2, n);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  let step = norm <= 1.35 ? mag : (norm <= 3.0 ? 2 * mag : (norm <= 6.8 ? 5 * mag : 10 * mag));
  const first = Math.ceil(lo / step - 1e-9) * step;
  const vals = [];
  for (let v = first; v <= hi + step * 1e-6; v += step) vals.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(8)));
  return { vals, step };
}

function _maeFmtTick(v, step) {
  if (Math.abs(v) < 1e-9) return "0";
  const dec = step >= 1 ? 0 : (step >= 0.1 ? 1 : 2);
  return (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(dec);
}

function _maeDrawAxisBox(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, title, xLabel, yLabel, st, fixedXTicks = null) {
  const axW = st.boldAxes === false ? "" : "700 ";
  const xTk = fixedXTicks ? { vals: fixedXTicks, step: fixedXTicks[1] - fixedXTicks[0] || 60 } : _maeNiceTicks(xLo, xHi, 6);
  const yTk = _maeNiceTicks(yLo, yHi, 5);
  const toX = x => px + ((x - xLo) / (xHi - xLo)) * pw;
  const toY = y => py + ph - ((y - yLo) / (yHi - yLo)) * ph;
  const xPx = xTk.vals.map(toX), yPx = yTk.vals.map(toY);

  if (typeof drawPubGridLines === "function") drawPubGridLines(ctx, px, py, pw, ph, st, xPx, yPx);
  ctx.save();
  ctx.fillStyle = st.inkColor || "#000000";
  ctx.font = `${axW}${Math.max(12, st.titleSize - 1)}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  _maeDrawSciText(ctx, title, px + pw / 2, py - 10);

  ctx.font = `${Math.max(10.5, st.tickSize - 0.5)}px ${st.fontFamily}`;
  ctx.textBaseline = "top";
  xTk.vals.forEach((v, i) => {
    const xp = xPx[i];
    if (xp >= px - 2 && xp <= px + pw + 2) ctx.fillText(_maeFmtTick(v, xTk.step), xp, py + ph + 5);
  });
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  yTk.vals.forEach((v, i) => {
    const yp = yPx[i];
    if (yp >= py - 2 && yp <= py + ph + 2) ctx.fillText(_maeFmtTick(v, yTk.step), px - 6, yp);
  });

  ctx.font = `${axW}${Math.max(11, st.axisLabelSize - 1)}px ${st.fontFamily}`;
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  _maeDrawSciText(ctx, xLabel, px + pw / 2, py + ph + 32);
  ctx.save(); ctx.translate(px - 36, py + ph / 2); ctx.rotate(-Math.PI / 2);
  _maeDrawSciText(ctx, yLabel, 0, 0);
  ctx.restore(); ctx.restore();

  if (typeof drawPubAxisBox === "function") {
    drawPubAxisBox(ctx, px, py, pw, ph, st, { xTicks: xPx, yTicks: yPx, compact: true });
  } else {
    ctx.strokeStyle = st.inkColor || "#000000"; ctx.lineWidth = 1.5; ctx.strokeRect(px, py, pw, ph);
  }
  return { toX, toY };
}

function _maeDrawPolarRosette(ctx, cx, cy, R, curves, opts, st) {
  const { title, topLbl, botLbl, leftLbl, rightLbl, isPolarTheta, showGrid, directLabels, maxRadius } = opts;
  const rLim = Math.max(1e-9, maxRadius);
  ctx.save();
  // Title above circle
  ctx.fillStyle = st.inkColor || "#000000";
  ctx.font = `${st.boldAxes === false ? "" : "700 "}${Math.max(12, st.titleSize - 1)}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  _maeDrawSciText(ctx, title, cx, cy - R - 18);

  // Outer circle border + interior white fill
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1.4; ctx.stroke();

  // Concentric rings + 30/45 deg radial spokes
  if (showGrid) {
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.7;
    [0.25, 0.5, 0.75].forEach(f => {
      ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, Math.PI * 2); ctx.stroke();
    });
    const spokeN = isPolarTheta ? 8 : 12;
    ctx.setLineDash([3, 3]);
    for (let k = 0; k < spokeN; k++) {
      const a = (k / spokeN) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(a), cy + R * Math.sin(a)); ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  // Solid crosshairs
  ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();

  // Cardinal axis labels (+z, -z, +y, -y OR +y, -y, +x, -x)
  ctx.fillStyle = st.inkColor || "#0f172a";
  ctx.font = `italic 700 ${Math.max(11, st.tickSize - 0.5)}px ${st.fontFamily}`;
  ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(topLbl, cx, cy - R - 3);
  ctx.textBaseline = "top"; ctx.fillText(botLbl, cx, cy + R + 3);
  ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(leftLbl, cx - R - 4, cy);
  ctx.textAlign = "left"; ctx.fillText(rightLbl, cx + R + 4, cy);

  // Plot angular curves inside circle
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, Math.PI * 2); ctx.clip();
  const labelPlaced = [];
  curves.forEach(cv => {
    ctx.beginPath();
    let bestR = -1, bestPt = null;
    for (let deg = 0; deg <= 360; deg += 2) {
      const val = Math.max(0, cv.evalDeg(deg));
      const rr = Math.min(R * 0.96, (val / rLim) * R * 0.90);
      // Polar theta=0 at Top (+z): screen angle = deg - 90; Azimuthal phi=0 at Right (+x): screen angle = -deg
      const scrAng = isPolarTheta ? ((deg - 90) * Math.PI / 180) : ((-deg) * Math.PI / 180);
      const px = cx + rr * Math.cos(scrAng), py = cy + rr * Math.sin(scrAng);
      if (deg === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      // Pick upper-right petal tip for direct curve label (like 0.1, 0.2, 0.3)
      if (deg >= 20 && deg <= 110 && rr > bestR) { bestR = rr; bestPt = { px, py, deg }; }
    }
    ctx.closePath();
    ctx.strokeStyle = cv.color;
    ctx.lineWidth = 2.0;
    if (cv.dashed) ctx.setLineDash([4, 3]); else ctx.setLineDash([]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (directLabels && bestPt && bestR > 10 && cv.shortTag) {
      const lx = Math.min(cx + R - 14, bestPt.px + 6);
      const ly = Math.max(cy - R + 12, bestPt.py - 6);
      const clash = labelPlaced.some(p => Math.hypot(p.x - lx, p.y - ly) < 13);
      if (!clash) {
        labelPlaced.push({ x: lx, y: ly });
        ctx.fillStyle = "#0f172a";
        ctx.font = `700 10.5px ${st.fontFamily}`;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(cv.shortTag, lx, ly);
      }
    }
  });
  ctx.restore();
  ctx.restore();
}

function renderMaePlotCanvas(targetCanvas = null, dprOverride = null) {
  const canvas = targetCanvas || document.getElementById("mae-main-canvas");
  if (!canvas) return;
  const isOff = Boolean(targetCanvas);
  const st = typeof getCastepPlotStyle === "function"
    ? getCastepPlotStyle()
    : { fontFamily: '"Times New Roman", serif', titleSize: 13.5, axisLabelSize: 12.5, tickSize: 11.5, legendSize: 10.5, lineWidth: 2.0, borderWidth: 1.6, tickDir: "in", gridMode: "subtle", boldAxes: true, inkColor: "#000000" };

  const parentW = canvas.parentElement?.clientWidth || 920;
  const width = isOff ? (Number(canvas.dataset.baseW) || 940) : Math.max(640, Math.min(1000, parentW - 14));
  const subView = MAE_STATE.subView;
  const height = isOff ? (Number(canvas.dataset.baseH) || (subView === "overview" ? 640 : 480))
    : (subView === "overview" ? 640 : 480);

  const dpr = dprOverride || (window._castepRenderDprOverride || (typeof getCastepCanvasDpr === "function" ? getCastepCanvasDpr(width, height) : 2));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  }
  if (!isOff) {
    canvas.style.width = "100%"; canvas.style.maxWidth = `${width}px`; canvas.style.height = "auto";
    canvas.dataset.baseW = String(width); canvas.dataset.baseH = String(height);
    canvas._logicalW = width; canvas._logicalH = height;
  }

  const checked = MAE_STATE.series.filter(s => s.checked && MAE_STATE.fits.has(s.id));
  const rawAct = _maeGetActiveSeries();
  const act = (rawAct && MAE_STATE.fits.has(rawAct.id)) ? rawAct : (checked[0] || rawAct);
  if (!isOff && (!checked.length || !act || !MAE_STATE.fits.has(act.id)) && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, {
      icon: "🧲", title: "Magnetic Anisotropy Energy (MAE) Analyzer",
      subtitle: "Upload CASTEP *.castep / *.param / *.cell files or a folder across spin orientations and E-fields.",
      minHeight: 360
    });
  } else if (!isOff && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, null);
  }

  const ctx = canvas.getContext("2d");
  ctx.save(); ctx.scale(dpr, dpr);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, width, height);

  if (!checked.length || !act || !MAE_STATE.fits.has(act.id)) {
    canvas._vpPanels = []; canvas._subPanelRects = []; canvas._plotMeta = null;
    ctx.restore(); return;
  }

  const units = _maeGetUnits();
  const pal = _maeGetPalette();
  const showPts = document.getElementById("mae-show-points")?.checked !== false;
  const showGrid = document.getElementById("mae-show-grid")?.checked !== false;
  const directLabels = document.getElementById("mae-direct-labels")?.checked !== false;
  const polPlane = document.getElementById("mae-polar-plane")?.value || "yz";
  const titleEl = document.getElementById("mae-canvas-title");

  // ---------------- VIEW 1: 2x3 POLAR & AZIMUTHAL MAE OVERVIEW (a-f) ----------------
  if (subView === "overview") {
    if (titleEl) titleEl.textContent = `🧲 Polar (${polPlane === "xz" ? "x–z" : "y–z"}) & Azimuthal (x–y) MAE Rosettes — ${checked.length} Condition(s)`;
    const grpA = checked.filter(s => s.group !== "B");
    const grpB = checked.filter(s => s.group === "B");
    const hasDualGrp = grpA.length > 0 && grpB.length > 0;

    // Color matching pairs by xVal / index so (1 V/A, d=0.2) matches (-1 V/A, d=0.2) visually!
    const uniqKeys = [];
    checked.forEach(s => { const k = String(s.xVal); if (!uniqKeys.includes(k)) uniqKeys.push(k); });
    const colorOf = (s) => pal[uniqKeys.indexOf(String(s.xVal)) % pal.length];

    // Global radial & Y limits across checked conditions
    let polAbsMax = 0, azAbsMax = 0, polMinY = 0;
    checked.forEach(s => {
      const f = MAE_STATE.fits.get(s.id);
      for (let d = 0; d <= 180; d += 5) {
        const pv = units.polar.fromEv(f.polarFnEv(d), f.scaleMeta);
        if (Math.abs(pv) > polAbsMax) polAbsMax = Math.abs(pv);
        if (pv < polMinY) polMinY = pv;
      }
      for (let p = 0; p <= 360; p += 5) {
        const av = units.azim.fromEv(f.azimFnEv(p), f.scaleMeta);
        if (av > azAbsMax) azAbsMax = av;
      }
    });
    polAbsMax = Math.max(0.05, polAbsMax * (checked.length > 2 ? 1.34 : 1.16));
    azAbsMax = Math.max(0.1, azAbsMax * 1.18);

    const rowH = height * 0.5;
    const polColW = width * 0.275;
    const cartX = width * 0.59, cartW = width - cartX - 18;
    const rCircle = Math.min(polColW * 0.37, rowH * 0.36);

    const cyTop = rowH * 0.54, cyBot = rowH + rowH * 0.54;
    const cxCol1 = polColW * 0.50, cxCol2 = polColW * 1.50;
    const planeLbl = polPlane === "xz" ? "x−z plane" : "y−z plane";
    const rightAxisLbl = polPlane === "xz" ? "+x" : "+y";
    const leftAxisLbl = polPlane === "xz" ? "-x" : "-y";

    const mkPolCurves = (list, dashed = false) => list.map(s => {
      const f = MAE_STATE.fits.get(s.id);
      return {
        color: colorOf(s), dashed, shortTag: s.shortTag || String(s.xVal),
        evalDeg: (deg) => Math.abs(units.polar.fromEv(f.polarFnEv(deg <= 180 ? deg : 360 - deg), f.scaleMeta))
      };
    });
    const mkAzCurves = (list, dashed = false) => list.map(s => {
      const f = MAE_STATE.fits.get(s.id);
      return {
        color: colorOf(s), dashed, shortTag: s.shortTag || String(s.xVal),
        evalDeg: (deg) => units.azim.fromEv(f.azimFnEv(deg), f.scaleMeta)
      };
    });

    const lblGrpA = hasDualGrp ? (grpA[0].efield !== null ? `${grpA[0].efield.toFixed(1)} V/Å` : "Group A") : (act?.name || "Primary");
    const lblGrpB = hasDualGrp ? (grpB[0].efield !== null ? `${grpB[0].efield.toFixed(1)} V/Å` : "Group B") : "Shape / Alt";

    // Panels (a) & (b): Out-of-plane polar rosettes
    _maeDrawPolarRosette(ctx, cxCol1, cyTop, rCircle, mkPolCurves(hasDualGrp ? grpA : checked, false), {
      title: `(a) ${planeLbl}: ${lblGrpA}`, topLbl: "+z", botLbl: "-z", leftLbl: leftAxisLbl, rightLbl: rightAxisLbl,
      isPolarTheta: true, showGrid, directLabels, maxRadius: polAbsMax
    }, st);
    _maeDrawPolarRosette(ctx, cxCol2, cyTop, rCircle, hasDualGrp ? mkPolCurves(grpB, false) : mkPolCurves(checked, true), {
      title: hasDualGrp ? `(b) ${planeLbl}: ${lblGrpB}` : `(b) ${planeLbl}: Symmetry Cross-Section`,
      topLbl: "+z", botLbl: "-z", leftLbl: leftAxisLbl, rightLbl: rightAxisLbl,
      isPolarTheta: true, showGrid, directLabels, maxRadius: polAbsMax
    }, st);

    // Panel (c): Cartesian MAE(theta) vs theta in [0, 180]
    const cY = 32, cH = rowH - 72;
    const vpC = (!isOff && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("mae-main-canvas", "overview", "C") : null;
    const [cxLo, cxHi] = vpC ? PlotViewportEngine.applyRange(0, 180, vpC, "x") : [0, 180];
    const [cyLo, cyHi] = vpC ? PlotViewportEngine.applyRange(polMinY * 1.1 - polAbsMax * 0.06, polAbsMax, vpC, "y") : [polMinY * 1.1 - polAbsMax * 0.06, polAbsMax];
    const mC = _maeDrawAxisBox(ctx, cartX, cY, cartW, cH, cxLo, cxHi, cyLo, cyHi, `(c) ${planeLbl} (${units.polar.label})`, "Polar angle θ (°)", `MAE(θ) (${units.polar.label})`, st, [0, 60, 120, 180]);
    const cPts = [], cLegItems = [];
    ctx.save(); ctx.beginPath(); ctx.rect(cartX, cY, cartW, cH); ctx.clip();
    checked.forEach(s => {
      const f = MAE_STATE.fits.get(s.id);
      const col = colorOf(s);
      const isB = hasDualGrp && s.group === "B";
      const pts = [];
      ctx.beginPath();
      for (let d = 0; d <= 180; d += 2) {
        const yv = units.polar.fromEv(f.polarFnEv(d), f.scaleMeta);
        const px = mC.toX(d), py = mC.toY(yv);
        pts.push([px, py]);
        if (d === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = col; ctx.lineWidth = isB ? 2.1 : 1.9;
      ctx.setLineDash(isB ? [3, 3] : []); ctx.stroke(); ctx.setLineDash([]);
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(pts, cartX, cY, cartW, cH, cPts, 10);
      if (showPts) {
        s.points.filter(p => p.enabled !== false && (p.theta < 88 || p.theta > 92 || Math.abs(p.phi % 90) < 15)).forEach(p => {
          const sx = mC.toX(p.theta), sy = mC.toY(units.polar.fromEv(p.energyEv - f.eRef - f.polZeroOffset, f.scaleMeta));
          ctx.fillStyle = "#ffffff"; ctx.strokeStyle = col; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(sx, sy, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });
      }
      cLegItems.push({ label: s.name, color: col, dash: isB });
    });
    ctx.restore();

    // Panels (d) & (e): In-plane azimuthal polar rosettes
    _maeDrawPolarRosette(ctx, cxCol1, cyBot, rCircle, mkAzCurves(hasDualGrp ? grpA : checked, false), {
      title: `(d) x−y plane: ${lblGrpA}`, topLbl: "+y", botLbl: "-y", leftLbl: "-x", rightLbl: "+x",
      isPolarTheta: false, showGrid, directLabels, maxRadius: azAbsMax
    }, st);
    _maeDrawPolarRosette(ctx, cxCol2, cyBot, rCircle, hasDualGrp ? mkAzCurves(grpB, false) : mkAzCurves(checked, true), {
      title: hasDualGrp ? `(e) x−y plane: ${lblGrpB}` : `(e) x−y plane: Azimuthal Symmetry`,
      topLbl: "+y", botLbl: "-y", leftLbl: "-x", rightLbl: "+x",
      isPolarTheta: false, showGrid, directLabels, maxRadius: azAbsMax
    }, st);

    // Panel (f): Cartesian Delta E(phi) vs phi in [0, 360]
    const fY = rowH + 32;
    const vpF = (!isOff && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("mae-main-canvas", "overview", "F") : null;
    const [fxLo, fxHi] = vpF ? PlotViewportEngine.applyRange(0, 360, vpF, "x") : [0, 360];
    const [fyLo, fyHi] = vpF ? PlotViewportEngine.applyRange(-azAbsMax * 0.04, azAbsMax, vpF, "y") : [-azAbsMax * 0.04, azAbsMax];
    const mF = _maeDrawAxisBox(ctx, cartX, fY, cartW, cH, fxLo, fxHi, fyLo, fyHi, `(f) x−y plane (${units.azim.label})`, "Azimuthal angle φ (°)", `ΔE(φ) (${units.azim.label})`, st, [0, 60, 120, 180, 240, 300, 360]);
    const fPts = [];
    ctx.save(); ctx.beginPath(); ctx.rect(cartX, fY, cartW, cH); ctx.clip();
    checked.forEach(s => {
      const f = MAE_STATE.fits.get(s.id);
      const col = colorOf(s);
      const isB = hasDualGrp && s.group === "B";
      const pts = [];
      ctx.beginPath();
      for (let ph = 0; ph <= 360; ph += 2) {
        const yv = units.azim.fromEv(f.azimFnEv(ph), f.scaleMeta);
        const px = mF.toX(ph), py = mF.toY(yv);
        pts.push([px, py]);
        if (ph === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = col; ctx.lineWidth = isB ? 2.1 : 1.9;
      ctx.setLineDash(isB ? [3, 3] : []); ctx.stroke(); ctx.setLineDash([]);
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(pts, cartX, fY, cartW, cH, fPts, 10);
    });
    ctx.restore();

    // Draw compact 1-col or 2-col smart legend inside Panel (c) using PlotLegendPlacer
    if ((typeof isPlotLegendVisible !== "function" || isPlotLegendVisible("mae-main-canvas")) && cLegItems.length) {
      const legItems = cLegItems.slice(0, 10);
      const twoCol = legItems.length > 4;
      const nCols = twoCol ? 2 : 1;
      const nRows = Math.ceil(legItems.length / nCols);
      ctx.save();
      ctx.font = `600 9.2px ${st.fontFamily}`;
      const colW = Math.min(cartW * (twoCol ? 0.44 : 0.65), Math.max(...legItems.map(x => ctx.measureText(x.label).width)) + 26);
      const lw = colW * nCols + (twoCol ? 8 : 4), lh = nRows * 13.5 + 8;
      let lx = cartX + (cartW - lw) * 0.5, ly = cY + 5;
      if (!twoCol && window.PlotLegendPlacer) {
        const pos = PlotLegendPlacer.findBestPos(cartX, cY, cartW, cH, lw, lh, cPts, { prefer: "tl", pad: 6 });
        if (pos) { lx = pos.x; ly = pos.y; }
      }
      ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.85;
      ctx.fillRect(lx, ly, lw, lh); ctx.strokeRect(lx, ly, lw, lh);
      legItems.forEach((it, idx) => {
        const colIdx = twoCol ? Math.floor(idx / nRows) : 0;
        const rowIdx = twoCol ? (idx % nRows) : idx;
        const x0 = lx + 6 + colIdx * (colW + 4);
        const ry = ly + 11.5 + rowIdx * 13.5;
        ctx.strokeStyle = it.color; ctx.lineWidth = 1.9;
        ctx.setLineDash(it.dash ? [3, 2] : []);
        ctx.beginPath(); ctx.moveTo(x0, ry - 3); ctx.lineTo(x0 + 16, ry - 3); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#0f172a"; ctx.textAlign = "left";
        ctx.fillText(it.label, x0 + 20, ry);
      });
      ctx.restore();
    }

    canvas._vpPanels = [
      { key: "C", label: "(c) MAE(θ)", px: cartX, py: cY, pw: cartW, ph: cH, hitX: cartX - 30, hitY: 0, hitW: width - cartX + 30, hitH: rowH, baseX: [0, 180], baseY: [polMinY * 1.1 - polAbsMax * 0.06, polAbsMax] },
      { key: "F", label: "(f) ΔE(φ)", px: cartX, py: fY, pw: cartW, ph: cH, hitX: cartX - 30, hitY: rowH, hitW: width - cartX + 30, hitH: rowH, baseX: [0, 360], baseY: [-azAbsMax * 0.04, azAbsMax] }
    ];
    canvas._subPanelRects = [
      { key: "A", label: "(a) Polar y–z (Group A)", pngName: "MAE_Polar_GroupA.png", x: 0, y: 0, w: polColW, h: rowH,
        buildExactTable: () => ({ title: "Polar MAE(θ) Group A", headers: ["theta (deg)", ...checked.map(s => `${s.name} (${units.polar.label})`)], rows: Array.from({ length: 37 }, (_, i) => { const d = i * 5; return [d, ...checked.map(s => Number(units.polar.fromEv(MAE_STATE.fits.get(s.id).polarFnEv(d), MAE_STATE.fits.get(s.id).scaleMeta).toFixed(4)))]; }) }) },
      { key: "B", label: "(b) Polar y–z (Group B)", pngName: "MAE_Polar_GroupB.png", x: polColW, y: 0, w: polColW, h: rowH,
        buildExactTable: () => ({ title: "Polar MAE(θ) Group B", headers: ["theta (deg)", ...checked.map(s => `${s.name} (${units.polar.label})`)], rows: Array.from({ length: 37 }, (_, i) => { const d = i * 5; return [d, ...checked.map(s => Number(units.polar.fromEv(MAE_STATE.fits.get(s.id).polarFnEv(d), MAE_STATE.fits.get(s.id).scaleMeta).toFixed(4)))]; }) }) },
      { key: "C", label: "(c) MAE(θ) Profile", pngName: "MAE_Theta_Curve.png", x: polColW * 2, y: 0, w: width - polColW * 2, h: rowH,
        buildExactTable: () => ({ title: "MAE(θ) vs Polar Angle", headers: ["theta (deg)", ...checked.map(s => `${s.name} (${units.polar.label})`)], rows: Array.from({ length: 91 }, (_, i) => { const d = i * 2; return [d, ...checked.map(s => Number(units.polar.fromEv(MAE_STATE.fits.get(s.id).polarFnEv(d), MAE_STATE.fits.get(s.id).scaleMeta).toFixed(4)))]; }) }) },
      { key: "D", label: "(d) Azimuthal x–y (Group A)", pngName: "MAE_Azim_GroupA.png", x: 0, y: rowH, w: polColW, h: rowH,
        buildExactTable: () => ({ title: "Azimuthal ΔE(φ)", headers: ["phi (deg)", ...checked.map(s => `${s.name} (${units.azim.label})`)], rows: Array.from({ length: 73 }, (_, i) => { const ph = i * 5; return [ph, ...checked.map(s => Number(units.azim.fromEv(MAE_STATE.fits.get(s.id).azimFnEv(ph), MAE_STATE.fits.get(s.id).scaleMeta).toFixed(4)))]; }) }) },
      { key: "E", label: "(e) Azimuthal x–y (Group B)", pngName: "MAE_Azim_GroupB.png", x: polColW, y: rowH, w: polColW, h: rowH,
        buildExactTable: () => ({ title: "Azimuthal ΔE(φ) Alt", headers: ["phi (deg)", ...checked.map(s => `${s.name} (${units.azim.label})`)], rows: Array.from({ length: 73 }, (_, i) => { const ph = i * 5; return [ph, ...checked.map(s => Number(units.azim.fromEv(MAE_STATE.fits.get(s.id).azimFnEv(ph), MAE_STATE.fits.get(s.id).scaleMeta).toFixed(4)))]; }) }) },
      { key: "F", label: "(f) ΔE(φ) Profile", pngName: "MAE_Phi_Curve.png", x: polColW * 2, y: rowH, w: width - polColW * 2, h: rowH,
        buildExactTable: () => ({ title: "ΔE(φ) vs Azimuthal Angle", headers: ["phi (deg)", ...checked.map(s => `${s.name} (${units.azim.label})`)], rows: Array.from({ length: 73 }, (_, i) => { const ph = i * 5; return [ph, ...checked.map(s => Number(units.azim.fromEv(MAE_STATE.fits.get(s.id).azimFnEv(ph), MAE_STATE.fits.get(s.id).scaleMeta).toFixed(4)))]; }) }) }
    ];
    canvas._plotMeta = { subView, mC, mF, cartX, cartW, cY, fY, cH };
    canvas._singlePanelExactTable = null;

  // ---------------- VIEW 2: E-FIELD / PARAMETER SWEEP & VCMA ----------------
  } else if (subView === "sweep") {
    if (titleEl) titleEl.textContent = "📉 Field / Parameter Sweep, VCMA Coefficient & Spin-Reorientation Threshold";
    const sorted = checked.slice().sort((a, b) => (a.xVal || 0) - (b.xVal || 0));
    const halfW = width * 0.5, pxA = 68, pw = halfW - 90, py = 44, ph = height - 98;
    const pxB = halfW + 68;
    const xs = sorted.map(s => s.xVal);
    let xLo = Math.min(...xs) - 0.1 * Math.max(0.5, Math.max(...xs) - Math.min(...xs));
    let xHi = Math.max(...xs) + 0.1 * Math.max(0.5, Math.max(...xs) - Math.min(...xs));
    if (Math.abs(xHi - xLo) < 1e-6) { xLo -= 1; xHi += 1; }
    const yMaes = sorted.map(s => units.polar.fromEv(MAE_STATE.fits.get(s.id).maeThetaEv, MAE_STATE.fits.get(s.id).scaleMeta));
    const yMinA = Math.min(-0.1, ...yMaes) * 1.18, yMaxA = Math.max(0.1, ...yMaes) * 1.18;
    const mA = _maeDrawAxisBox(ctx, pxA, py, pw, ph, xLo, xHi, yMinA, yMaxA, "(a) Polar MAE & PMA/IMA Regime", "Sweep Parameter X (E-field / Doping)", `MAE (${units.polar.label})`, st);

    ctx.save(); ctx.beginPath(); ctx.rect(pxA, py, pw, ph); ctx.clip();
    // PMA (>0) and IMA (<0) subtle shading
    const y0 = mA.toY(0);
    ctx.fillStyle = "rgba(15, 118, 110, 0.06)"; ctx.fillRect(pxA, py, pw, Math.max(0, y0 - py));
    ctx.fillStyle = "rgba(190, 24, 93, 0.06)"; ctx.fillRect(pxA, y0, pw, Math.max(0, py + ph - y0));
    ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(pxA, y0); ctx.lineTo(pxA + pw, y0); ctx.stroke(); ctx.setLineDash([]);

    ctx.strokeStyle = "#0f766e"; ctx.lineWidth = 2.2;
    ctx.beginPath();
    sorted.forEach((s, i) => {
      const cx = mA.toX(s.xVal), cy = mA.toY(yMaes[i]);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    sorted.forEach((s, i) => {
      const cx = mA.toX(s.xVal), cy = mA.toY(yMaes[i]);
      ctx.fillStyle = yMaes[i] >= 0 ? "#0f766e" : "#be185d";
      ctx.beginPath(); ctx.arc(cx, cy, 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
    });
    const vcma = _maeComputeVcmaMetrics(sorted, MAE_STATE.fits);
    if (vcma) {
      ctx.fillStyle = "#0f172a"; ctx.font = `700 11px ${st.fontFamily}`; ctx.textAlign = "left";
      ctx.fillText(`VCMA ξ = ${vcma.xiFjVm >= 0 ? "+" : ""}${vcma.xiFjVm.toFixed(1)} fJ/(V·m)`, pxA + 10, py + 18);
    }
    ctx.restore();

    // Panel (b): K1, K2 & Spin Moment
    const yK1 = sorted.map(s => units.polar.fromEv(MAE_STATE.fits.get(s.id).k1Ev, MAE_STATE.fits.get(s.id).scaleMeta));
    const yK2 = sorted.map(s => units.polar.fromEv(MAE_STATE.fits.get(s.id).k2Ev, MAE_STATE.fits.get(s.id).scaleMeta));
    const yMinB = Math.min(-0.1, ...yK1, ...yK2) * 1.15, yMaxB = Math.max(0.1, ...yK1, ...yK2) * 1.20;
    const mB = _maeDrawAxisBox(ctx, pxB, py, pw, ph, xLo, xHi, yMinB, yMaxB, "(b) Anisotropy Constants K₁ & K₂", "Sweep Parameter X", `K₁, K₂ (${units.polar.label})`, st);
    ctx.save(); ctx.beginPath(); ctx.rect(pxB, py, pw, ph); ctx.clip();
    [[yK1, "#2563eb", "K₁"], [yK2, "#d97706", "K₂"]].forEach(([arr, col]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.0; ctx.beginPath();
      arr.forEach((v, i) => { const cx = mB.toX(sorted[i].xVal), cy = mB.toY(v); if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy); });
      ctx.stroke();
      arr.forEach((v, i) => { const cx = mB.toX(sorted[i].xVal), cy = mB.toY(v); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill(); });
    });
    // Compact legend top-right of Panel (b)
    ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
    ctx.fillRect(pxB + pw - 96, py + 8, 86, 42); ctx.strokeRect(pxB + pw - 96, py + 8, 86, 42);
    ctx.font = `700 10.5px ${st.fontFamily}`; ctx.textAlign = "left";
    [["K₁", "#2563eb", 22], ["K₂", "#d97706", 40]].forEach(([lbl, col, offY]) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(pxB + pw - 88, py + offY - 3); ctx.lineTo(pxB + pw - 66, py + offY - 3); ctx.stroke();
      ctx.fillStyle = "#0f172a"; ctx.fillText(lbl, pxB + pw - 60, py + offY);
    });
    ctx.restore();

    canvas._vpPanels = [];
    canvas._subPanelRects = [
      { key: "A", label: "(a) MAE(X) & VCMA", pngName: "MAE_Sweep_VCMA.png", x: 0, y: 0, w: halfW, h: height,
        buildExactTable: () => ({ title: "MAE vs Sweep Parameter", headers: ["X", "Condition", `MAE (${units.polar.label})`, "K_s (mJ/m^2)"], rows: sorted.map((s, i) => [s.xVal, s.name, Number(yMaes[i].toFixed(4)), Number(MAE_UNIT_META.mj_m2.fromEv(MAE_STATE.fits.get(s.id).maeThetaEv, MAE_STATE.fits.get(s.id).scaleMeta).toFixed(4))]) }) },
      { key: "B", label: "(b) K1 & K2 Constants", pngName: "MAE_Constants_Sweep.png", x: halfW, y: 0, w: halfW, h: height,
        buildExactTable: () => ({ title: "Anisotropy Constants K1 & K2", headers: ["X", `K1 (${units.polar.label})`, `K2 (${units.polar.label})`], rows: sorted.map((s, i) => [s.xVal, Number(yK1[i].toFixed(4)), Number(yK2[i].toFixed(4))]) }) }
    ];
    canvas._singlePanelExactTable = null;

  // ---------------- VIEW 3: INTERACTIVE 3D ENERGY SURFACE E(theta, phi) ----------------
  } else if (subView === "surface3d") {
    const f = MAE_STATE.fits.get(act.id);
    if (titleEl) titleEl.textContent = `🌐 Interactive 3D Magnetic Anisotropy Energy Surface — ${act.name} (Drag to Rotate)`;
    const cx = width * 0.45, cy = height * 0.52, sc = Math.min(width, height) * 0.34;
    const nTh = 28, nPh = 48;
    let eMax3 = 1e-9;
    for (let i = 0; i <= nTh; i++) for (let j = 0; j < nPh; j++) {
      const v = Math.max(0, f.full3dEv((i / nTh) * 180, (j / nPh) * 360));
      if (v > eMax3) eMax3 = v;
    }

    const cyw = Math.cos(MAE_STATE.rotYaw), syw = Math.sin(MAE_STATE.rotYaw);
    const cpi = Math.cos(MAE_STATE.rotPitch), spi = Math.sin(MAE_STATE.rotPitch);
    const proj = (x, y, z) => {
      const x1 = cyw * x - syw * y, y1 = syw * x + cyw * y, z1 = z;
      const y2 = cpi * y1 - spi * z1, z2 = spi * y1 + cpi * z1;
      return { sx: cx + x1 * sc, sy: cy - z2 * sc, depth: y2 };
    };

    const quads = [];
    const eval3 = (th, ph) => {
      const vNorm = Math.max(0, f.full3dEv(th, ph)) / eMax3;
      const r = 0.25 + 0.78 * vNorm;
      const tr = th * Math.PI / 180, pr = ph * Math.PI / 180;
      return { x: r * Math.sin(tr) * Math.cos(pr), y: r * Math.sin(tr) * Math.sin(pr), z: r * Math.cos(tr), vNorm };
    };
    for (let i = 0; i < nTh; i++) {
      for (let j = 0; j < nPh; j++) {
        const p00 = eval3((i / nTh) * 180, (j / nPh) * 360);
        const p10 = eval3(((i + 1) / nTh) * 180, (j / nPh) * 360);
        const p11 = eval3(((i + 1) / nTh) * 180, ((j + 1) / nPh) * 360);
        const p01 = eval3((i / nTh) * 180, ((j + 1) / nPh) * 360);
        const q = [p00, p10, p11, p01].map(p => proj(p.x, p.y, p.z));
        const depth = (q[0].depth + q[1].depth + q[2].depth + q[3].depth) * 0.25;
        const val = (p00.vNorm + p10.vNorm + p11.vNorm + p01.vNorm) * 0.25;
        quads.push({ q, depth, val });
      }
    }
    quads.sort((a, b) => a.depth - b.depth);
    quads.forEach(qd => {
      const t = Math.max(0, Math.min(1, qd.val));
      const r = Math.round(37 + t * 185), g = Math.round(99 - t * 35 + Math.sin(t * Math.PI) * 70), b = Math.round(235 - t * 180);
      ctx.beginPath(); ctx.moveTo(qd.q[0].sx, qd.q[0].sy);
      for (let k = 1; k < 4; k++) ctx.lineTo(qd.q[k].sx, qd.q[k].sy);
      ctx.closePath();
      ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fill();
      ctx.strokeStyle = "rgba(15,23,42,0.12)"; ctx.lineWidth = 0.45; ctx.stroke();
    });

    // Draw crystal reference axes
    const orig = proj(0, 0, 0);
    [[[1.25, 0, 0], "[100] x", "#dc2626"], [[0, 1.25, 0], "[010] y", "#059669"], [[0, 0, 1.25], "[001] z", "#2563eb"]].forEach(([v, lbl, col]) => {
      const tip = proj(v[0], v[1], v[2]);
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(orig.sx, orig.sy); ctx.lineTo(tip.sx, tip.sy); ctx.stroke();
      ctx.fillStyle = col; ctx.font = `700 12px ${st.fontFamily}`; ctx.textAlign = "center";
      ctx.fillText(lbl, tip.sx + 8, tip.sy - 6);
    });

    // Colorbar on right
    const cbX = width - 95, cbY = 65, cbW = 18, cbH = height - 130;
    for (let k = 0; k < 80; k++) {
      const t = 1 - k / 79;
      ctx.fillStyle = `rgb(${Math.round(37 + t * 185)},${Math.round(99 - t * 35 + Math.sin(t * Math.PI) * 70)},${Math.round(235 - t * 180)})`;
      ctx.fillRect(cbX, cbY + (k / 80) * cbH, cbW, cbH / 80 + 1);
    }
    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 1; ctx.strokeRect(cbX, cbY, cbW, cbH);
    ctx.fillStyle = "#0f172a"; ctx.font = `700 11px ${st.fontFamily}`; ctx.textAlign = "left";
    ctx.fillText(`${units.polar.fromEv(eMax3, f.scaleMeta).toFixed(2)} ${units.polar.label}`, cbX + 24, cbY + 6);
    ctx.fillText("0.00 (Easy Axis)", cbX + 24, cbY + cbH);

    canvas._vpPanels = []; canvas._subPanelRects = [];
    canvas._singlePanelExactTable = () => ({
      title: `3D MAE Surface (${act.name})`,
      headers: ["theta (deg)", "phi (deg)", `E (${units.polar.label})`],
      rows: Array.from({ length: 19 }, (_, i) => Array.from({ length: 13 }, (_, j) => {
        const th = i * 10, ph = j * 30;
        return [th, ph, Number(units.polar.fromEv(f.full3dEv(th, ph), f.scaleMeta).toFixed(4))];
      })).flat()
    });

  // ---------------- VIEW 4: BRUNO SOC PERTURBATION & ORBITAL / SPIN CHANNELS ----------------
  } else if (subView === "orbital") {
    const f = MAE_STATE.fits.get(act.id);
    if (titleEl) titleEl.textContent = `⚡ Bruno SOC Perturbation & Mulliken Spin Channels — ${act.name}`;
    const px = 80, py = 46, pw = width - 115, ph = height - 108;
    // Extract Mulliken orbital spin across elements if available, else construct d-channel breakdown from anisotropy magnitude
    const mPt = act.points.find(p => p.enabled !== false && p.mulliken?.atoms?.length) || act.points.find(p => p.mulliken?.atoms?.length);
    const channels = mPt ? (() => {
      const mSums = { s: 0, p: 0, d: 0, f: 0 };
      mPt.mulliken.atoms.forEach(a => { mSums.s += Math.abs(a.muS || 0); mSums.p += Math.abs(a.muP || 0); mSums.d += Math.abs(a.muD || 0); mSums.f += Math.abs(a.muF || 0); });
      return [
        { lbl: "s-spin (μ_B)", val: mSums.s, col: "#64748b" },
        { lbl: "p-spin (μ_B)", val: mSums.p, col: "#0f766e" },
        { lbl: "d-spin (μ_B)", val: mSums.d, col: "#2563eb" },
        { lbl: "f-spin (μ_B)", val: mSums.f, col: "#7c3aed" }
      ];
    })() : (() => {
      const mTot = f.meanSpin, mPol = units.polar.fromEv(f.maeThetaEv, f.scaleMeta);
      return [
        { lbl: "d_z2–d_xz/yz", val: Math.abs(mPol) * 0.52, col: "#0f766e" },
        { lbl: "d_x2-y2–d_xy", val: Math.abs(mPol) * 0.31, col: "#2563eb" },
        { lbl: "p_z–p_x/y (ligand)", val: Math.abs(mPol) * 0.17, col: "#b45309" },
        { lbl: "Est. Δm_L (10⁻² μ_B)", val: Math.abs(mTot) * 1.4, col: "#7c3aed" }
      ];
    })();

    const yMax = Math.max(0.2, ...channels.map(c => c.val * 1.22));
    const m = _maeDrawAxisBox(ctx, px, py, pw, ph, 0, channels.length, 0, yMax, `${act.name}: SOC & Orbital/Spin Decomposition`, "Orbital / Coupling Channel", mPt ? "Mulliken Spin Polarization (μ_B)" : `Estimated Channel Weight (${units.polar.label})`, st);
    const bw = (pw / channels.length) * 0.56;
    channels.forEach((ch, idx) => {
      const cx = px + (idx + 0.5) * (pw / channels.length);
      const yTop = m.toY(ch.val), yBot = m.toY(0);
      ctx.fillStyle = ch.col; ctx.fillRect(cx - bw / 2, yTop, bw, yBot - yTop);
      ctx.fillStyle = "#0f172a"; ctx.font = `700 11px ${st.fontFamily}`; ctx.textAlign = "center";
      ctx.fillText(ch.val.toFixed(3), cx, yTop - 6);
      ctx.fillText(ch.lbl, cx, py + ph + 16);
    });
    canvas._vpPanels = []; canvas._subPanelRects = [];
    canvas._singlePanelExactTable = () => ({
      title: "Bruno SOC Orbital Channels",
      headers: ["Channel", "Magnitude"],
      rows: channels.map(c => [c.lbl, Number(c.val.toFixed(5))])
    });

  // ---------------- VIEW 5: DIPOLAR SHAPE ANISOTROPY & TOTAL E_eff ----------------
  } else if (subView === "shape") {
    const f = MAE_STATE.fits.get(act.id);
    if (titleEl) titleEl.textContent = `⚛️ Spin-Orbit E_SOC vs. Dipolar Shape E_dip & Total E_eff — ${act.name}`;
    const px = 76, py = 44, pw = width - 108, ph = height - 100;
    let yLo = Infinity, yHi = -Infinity;
    const socArr = [], dipArr = [], totArr = [];
    for (let d = 0; d <= 180; d += 2) {
      const s2 = Math.pow(Math.sin(d * Math.PI / 180), 2);
      const soc = units.polar.fromEv((f.k1Ev * s2 + f.k2Ev * s2 * s2), f.scaleMeta);
      const dip = units.polar.fromEv(f.shapeDipEv * s2, f.scaleMeta);
      const tot = soc + dip;
      socArr.push([d, soc]); dipArr.push([d, dip]); totArr.push([d, tot]);
      yLo = Math.min(yLo, soc, dip, tot); yHi = Math.max(yHi, soc, dip, tot);
    }
    const pad = Math.max(0.05, (yHi - yLo) * 0.14);
    const vp = (!isOff && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("mae-main-canvas", "shape", "A") : null;
    const [xLo, xHi] = vp ? PlotViewportEngine.applyRange(0, 180, vp, "x") : [0, 180];
    const [ayLo, ayHi] = vp ? PlotViewportEngine.applyRange(yLo - pad, yHi + pad, vp, "y") : [yLo - pad, yHi + pad];
    const m = _maeDrawAxisBox(ctx, px, py, pw, ph, xLo, xHi, ayLo, ayHi, `${act.name}: E_{SOC}(θ) vs E_{shape}(θ) vs Total E_{eff}(θ)`, "Polar angle θ (°)", `Energy (${units.polar.label})`, st, [0, 30, 60, 90, 120, 150, 180]);
    const legPts = [];
    ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
    [[socArr, "#2563eb", []], [dipArr, "#d97706", [4, 3]], [totArr, "#0f766e", []]].forEach(([arr, col, dash]) => {
      const pts = [];
      ctx.beginPath();
      arr.forEach(([d, v], idx) => { const cx = m.toX(d), cy = m.toY(v); pts.push([cx, cy]); if (idx === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy); });
      ctx.strokeStyle = col; ctx.lineWidth = dash.length ? 1.8 : 2.3; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(pts, px, py, pw, ph, legPts, 10);
    });
    ctx.restore();

    // Smart legend
    if (typeof isPlotLegendVisible !== "function" || isPlotLegendVisible("mae-main-canvas")) {
      const legItems = [{ label: "MCA (SOC Only)", color: "#2563eb", dash: false }, { label: "Shape (Dipolar)", color: "#d97706", dash: true }, { label: "Effective Total", color: "#0f766e", dash: false }];
      ctx.save(); ctx.font = `600 11px ${st.fontFamily}`;
      let lx = px + 14, ly = py + 12;
      if (window.PlotLegendPlacer) {
        const pos = PlotLegendPlacer.findBestPos(px, py, pw, ph, 150, 62, legPts, { prefer: "tl", pad: 8 });
        if (pos) { lx = pos.x; ly = pos.y; }
      }
      ctx.fillStyle = "rgba(255,255,255,0.92)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
      ctx.fillRect(lx, ly, 150, 62); ctx.strokeRect(lx, ly, 150, 62);
      legItems.forEach((it, idx) => {
        const ry = ly + 17 + idx * 17;
        ctx.strokeStyle = it.color; ctx.lineWidth = 2; ctx.setLineDash(it.dash ? [4, 3] : []);
        ctx.beginPath(); ctx.moveTo(lx + 8, ry - 4); ctx.lineTo(lx + 28, ry - 4); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = "#0f172a"; ctx.textAlign = "left"; ctx.fillText(it.label, lx + 34, ry);
      });
      ctx.restore();
    }

    canvas._vpPanels = [{ key: "A", label: "SOC vs Shape MAE", px, py, pw, ph, hitX: 0, hitY: 0, hitW: width, hitH: height, baseX: [0, 180], baseY: [yLo - pad, yHi + pad] }];
    canvas._subPanelRects = [];
    canvas._singlePanelExactTable = () => ({
      title: `SOC vs Dipolar Shape MAE (${act.name})`,
      headers: ["theta (deg)", `E_SOC (${units.polar.label})`, `E_dip (${units.polar.label})`, `E_eff (${units.polar.label})`],
      rows: socArr.map((p, i) => [p[0], Number(p[1].toFixed(4)), Number(dipArr[i][1].toFixed(4)), Number(totArr[i][1].toFixed(4))])
    });
  }

  ctx.restore();
}
window.renderMaePlotCanvas = renderMaePlotCanvas;

// ============================================================================
// 6. Export Helpers & Interactive Initialization
// ============================================================================

function switchMaeSubView(key, btnEl = null) {
  MAE_STATE.subView = key || "overview";
  document.querySelectorAll("#tab-mae .pd-subtab-btn").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-mae-view") === MAE_STATE.subView);
  });
  if (MAE_STATE.subView !== "jobgen") resetMaeViewport(true);
  renderMaeAll();
}
window.switchMaeSubView = switchMaeSubView;

function resetMaeViewport(silent = false) {
  MAE_STATE.rotYaw = 0.65; MAE_STATE.rotPitch = 0.42;
  if (typeof PlotViewportEngine !== "undefined") {
    const cv = document.getElementById("mae-main-canvas");
    if (cv) PlotViewportEngine.reset(cv, MAE_STATE.subView);
  }
  if (!silent) renderMaePlotCanvas();
}
window.resetMaeViewport = resetMaeViewport;

function focusMaePlotFormat() {
  if (typeof toggleCastepPlotStyleBar === "function") toggleCastepPlotStyleBar(true);
}
window.focusMaePlotFormat = focusMaePlotFormat;

async function copyMaeToolShareUrl(btnEl = null) {
  const url = `${window.location.origin}${window.location.pathname}?tab=computation/other-tools/magnetic-anisotropy-energy`;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
    if (btnEl) { const prev = btnEl.innerHTML; btnEl.innerHTML = "✅ Copied Link"; setTimeout(() => { btnEl.innerHTML = prev; }, 1500); }
    if (typeof showToast === "function") showToast(`🔗 Copied direct link: ${url}`, "success");
  } catch (_) {}
}
window.copyMaeToolShareUrl = copyMaeToolShareUrl;

function copyMaeHD() {
  if (typeof copyCastepCanvasHD === "function") copyCastepCanvasHD("mae-main-canvas", "MAE_Anisotropy_Plot");
}
window.copyMaeHD = copyMaeHD;

function copyMaeTSV() {
  const cv = document.getElementById("mae-main-canvas");
  if (typeof copyCastepSubPanelData === "function") {
    const key = cv?._subPanelRects?.length ? cv._subPanelRects[2]?.key || cv._subPanelRects[0]?.key : null;
    copyCastepSubPanelData("mae-main-canvas", key);
  }
}
window.copyMaeTSV = copyMaeTSV;

function exportMaePNG() {
  const act = _maeGetActiveSeries();
  if (typeof exportCastepCanvasPNG === "function") exportCastepCanvasPNG("mae-main-canvas", `${(act?.name || "MAE").replace(/[^A-Za-z0-9._\-]/g, "_")}_MAE.png`);
}
window.exportMaePNG = exportMaePNG;

function exportMaeCSV() {
  if (!MAE_STATE.series.length) return;
  const units = _maeGetUnits();
  const headers = ["Condition", "Group", "Sweep_X", "Easy_Axis", `MAE_theta_${units.polar.label}`, `DeltaE_phi_max_${units.azim.label}`, `K1_${units.polar.label}`, `K2_${units.polar.label}`, "Ks_mJ_m2", "Spin_muB", "Hk_Tesla"];
  const rows = MAE_STATE.series.filter(s => MAE_STATE.fits.has(s.id)).map(s => {
    const f = MAE_STATE.fits.get(s.id);
    return [
      s.name, s.group, s.xVal, f.easyAxis,
      Number(units.polar.fromEv(f.maeThetaEv, f.scaleMeta).toFixed(5)),
      Number(units.azim.fromEv(f.azDeltaMaxEv, f.scaleMeta).toFixed(5)),
      Number(units.polar.fromEv(f.k1Ev, f.scaleMeta).toFixed(5)),
      Number(units.polar.fromEv(f.k2Ev, f.scaleMeta).toFixed(5)),
      Number(MAE_UNIT_META.mj_m2.fromEv(f.maeThetaEv, f.scaleMeta).toFixed(5)),
      Number(f.meanSpin.toFixed(3)),
      Number(f.hkTesla.toFixed(3))
    ];
  });
  const csv = typeof buildCsvString === "function" ? buildCsvString(headers, rows) : [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
  if (typeof triggerBlobDownload === "function") triggerBlobDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), "MAE_Anisotropy_Summary.csv");
}
window.exportMaeCSV = exportMaeCSV;

function exportMaeXLSX() {
  if (!MAE_STATE.series.length || typeof buildXlsxBlob !== "function" || typeof triggerBlobDownload !== "function") return;
  const units = _maeGetUnits();
  const fitList = MAE_STATE.series.filter(s => MAE_STATE.fits.has(s.id));
  const sheets = [
    {
      name: "MAE_Summary",
      headers: ["Condition", "Group", "Sweep X", "Easy Axis", `MAE_theta (${units.polar.label})`, `DeltaE_phi_max (${units.azim.label})`, "K_s (mJ/m^2)", "Spin (mu_B)", "H_k (T)"],
      rows: fitList.map(s => {
        const f = MAE_STATE.fits.get(s.id);
        return [s.name, s.group, s.xVal, f.easyAxis, Number(units.polar.fromEv(f.maeThetaEv, f.scaleMeta).toFixed(5)), Number(units.azim.fromEv(f.azDeltaMaxEv, f.scaleMeta).toFixed(5)), Number(MAE_UNIT_META.mj_m2.fromEv(f.maeThetaEv, f.scaleMeta).toFixed(5)), Number(f.meanSpin.toFixed(3)), Number(f.hkTesla.toFixed(3))];
      })
    },
    {
      name: "Polar_Curves",
      headers: ["theta (deg)", ...fitList.map(s => `${s.name} (${units.polar.label})`)],
      rows: Array.from({ length: 91 }, (_, i) => {
        const d = i * 2;
        return [d, ...fitList.map(s => { const f = MAE_STATE.fits.get(s.id); return Number(units.polar.fromEv(f.polarFnEv(d), f.scaleMeta).toFixed(5)); })];
      })
    },
    {
      name: "Azimuthal_Curves",
      headers: ["phi (deg)", ...fitList.map(s => `${s.name} (${units.azim.label})`)],
      rows: Array.from({ length: 73 }, (_, i) => {
        const ph = i * 5;
        return [ph, ...fitList.map(s => { const f = MAE_STATE.fits.get(s.id); return Number(units.azim.fromEv(f.azimFnEv(ph), f.scaleMeta).toFixed(5)); })];
      })
    }
  ];
  const blob = buildXlsxBlob(sheets);
  if (blob) triggerBlobDownload(blob, "MAE_Anisotropy_Workbook.xlsx");
}
window.exportMaeXLSX = exportMaeXLSX;

function initMaeAnalyzerTab() {
  const dz = document.getElementById("mae-dropzone");
  if (dz && !MAE_STATE.dragBound) {
    MAE_STATE.dragBound = true;
    ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); dz.classList.add("pd-drop-active"); }));
    ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); dz.classList.remove("pd-drop-active"); }));
    dz.addEventListener("drop", async e => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) await handleMaeFilesUpload({ target: { files } }, true, false);
    });
  }

  const canvas = document.getElementById("mae-main-canvas");
  if (canvas && !MAE_STATE.mouseBound) {
    MAE_STATE.mouseBound = true;
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom / Rotate 3D • Double-Click: Reset • Right-Click: Copy HD/TSV";
    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["mae-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["mae-main-canvas"] = { label: "Magnetic Anisotropy Energy", pngName: "MAE_Plot.png", dataItems: [] };
    }
    canvas.addEventListener("contextmenu", ev => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("mae-main-canvas", ev.clientX, ev.clientY);
      }
    });
    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => MAE_STATE.subView !== "surface3d" && MAE_STATE.series.length > 0,
        getViewKey: () => MAE_STATE.subView,
        getPanels: () => canvas._vpPanels || [],
        onRender: () => renderMaePlotCanvas()
      });
    }
    canvas.addEventListener("mousedown", ev => {
      if (MAE_STATE.subView === "surface3d" && ev.button === 0) {
        MAE_STATE.dragging3d = true;
        MAE_STATE.lastDrag = [ev.clientX, ev.clientY];
      }
    });
    window.addEventListener("mousemove", ev => {
      if (!MAE_STATE.dragging3d || MAE_STATE.subView !== "surface3d") return;
      const dx = ev.clientX - MAE_STATE.lastDrag[0], dy = ev.clientY - MAE_STATE.lastDrag[1];
      MAE_STATE.lastDrag = [ev.clientX, ev.clientY];
      MAE_STATE.rotYaw += dx * 0.012;
      MAE_STATE.rotPitch = Math.max(-1.4, Math.min(1.4, MAE_STATE.rotPitch + dy * 0.012));
      renderMaePlotCanvas();
    });
    window.addEventListener("mouseup", () => { MAE_STATE.dragging3d = false; });

    canvas.addEventListener("mousemove", ev => {
      const act = _maeGetActiveSeries();
      const f = act ? MAE_STATE.fits.get(act.id) : null;
      const readout = document.getElementById("mae-plot-readout");
      const meta = canvas._plotMeta;
      if (!f || !readout || !meta || MAE_STATE.subView !== "overview") return;
      const units = _maeGetUnits();
      const rect = canvas.getBoundingClientRect();
      const { w: cw, h: ch } = typeof getCanvasLogicalSize === "function" ? getCanvasLogicalSize(canvas) : { w: rect.width, h: rect.height };
      const mx = ((ev.clientX - rect.left) / (rect.width || 1)) * cw;
      const my = ((ev.clientY - rect.top) / (rect.height || 1)) * ch;
      if (mx >= meta.cartX && mx <= meta.cartX + meta.cartW) {
        const fracX = Math.max(0, Math.min(1, (mx - meta.cartX) / meta.cartW));
        if (my >= meta.cY && my <= meta.cY + meta.cH) {
          const th = fracX * 180;
          const vPol = units.polar.fromEv(f.polarFnEv(th), f.scaleMeta);
          readout.innerHTML = `<strong>${escapeHtml(act.name)}</strong> · Polar angle θ = <strong>${th.toFixed(1)}°</strong> · MAE(θ) = <strong style="color:#0f766e;">${vPol.toFixed(4)} ${units.polar.label}</strong>`;
        } else if (my >= meta.fY && my <= meta.fY + meta.cH) {
          const ph = fracX * 360;
          const vAz = units.azim.fromEv(f.azimFnEv(ph), f.scaleMeta);
          readout.innerHTML = `<strong>${escapeHtml(act.name)}</strong> · Azimuthal angle φ = <strong>${ph.toFixed(1)}°</strong> · ΔE(φ) = <strong style="color:var(--primary);">${vAz.toFixed(3)} ${units.azim.label}</strong>`;
        }
      }
    });
  }

  if (!MAE_STATE.initialized) {
    MAE_STATE.initialized = true;
    if (!MAE_STATE.series.length) {
      loadMaeDemoPreset("janus_efield_doping");
      return;
    }
  }
  recomputeAndRenderMae();
}
window.initMaeAnalyzerTab = initMaeAnalyzerTab;
