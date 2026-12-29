// ============================================================================
// VaspAn Official VASP Recommended PAW_PBE / PAW_LDA Reference Table,
// CPK Radii/Colors & Built-In VASP Demo Crystal Structures (v393)
// 100% License-Safe Metadata Only (NO copyrighted POTCAR file contents).
// ============================================================================

(function (global) {
  "use strict";

  // Official VASP Recommended PAW_PBE potentials (rec = recommended default, zval, enmax in eV, variants = alternates)
  // Format per element: { rec, zval, enmax, variants: { [potName]: [zval, enmax] }, mass, covR, vdwR, color, mag }
  const PAW_DB = {
    H:  { rec: "H",     zval: 1,  enmax: 250.0, variants: { H: [1,250.0], H_h: [1,700.0], H_s: [1,200.0] }, mass: 1.008, covR: 0.31, vdwR: 1.20, color: "#f8fafc", mag: 0.0 },
    He: { rec: "He",    zval: 2,  enmax: 478.9, variants: { He: [2,478.9] }, mass: 4.0026, covR: 0.28, vdwR: 1.40, color: "#d9ffff", mag: 0.0 },
    Li: { rec: "Li_sv", zval: 3,  enmax: 499.0, variants: { Li_sv: [3,499.0], Li: [1,140.0] }, mass: 6.94, covR: 1.28, vdwR: 1.82, color: "#cc80ff", mag: 0.0 },
    Be: { rec: "Be",    zval: 2,  enmax: 247.9, variants: { Be: [2,247.9], Be_sv: [4,308.5] }, mass: 9.0122, covR: 0.96, vdwR: 1.53, color: "#c2ff00", mag: 0.0 },
    B:  { rec: "B",     zval: 3,  enmax: 318.6, variants: { B: [3,318.6], B_h: [3,700.0], B_s: [3,269.0] }, mass: 10.81, covR: 0.84, vdwR: 1.92, color: "#ffb5b5", mag: 0.0 },
    C:  { rec: "C",     zval: 4,  enmax: 400.0, variants: { C: [4,400.0], C_h: [4,700.0], C_s: [4,273.9] }, mass: 12.011, covR: 0.76, vdwR: 1.70, color: "#475569", mag: 0.0 },
    N:  { rec: "N",     zval: 5,  enmax: 400.0, variants: { N: [5,400.0], N_h: [5,700.0], N_s: [5,279.8] }, mass: 14.007, covR: 0.71, vdwR: 1.55, color: "#2563eb", mag: 0.0 },
    O:  { rec: "O",     zval: 6,  enmax: 400.0, variants: { O: [6,400.0], O_h: [6,700.0], O_s: [6,282.8] }, mass: 15.999, covR: 0.66, vdwR: 1.52, color: "#dc2626", mag: 0.0 },
    F:  { rec: "F",     zval: 7,  enmax: 400.0, variants: { F: [7,400.0], F_h: [7,700.0], F_s: [7,298.8] }, mass: 18.998, covR: 0.57, vdwR: 1.47, color: "#84cc16", mag: 0.0 },
    Ne: { rec: "Ne",    zval: 8,  enmax: 343.6, variants: { Ne: [8,343.6] }, mass: 20.180, covR: 0.58, vdwR: 1.54, color: "#b3e3f5", mag: 0.0 },
    Na: { rec: "Na_pv", zval: 7,  enmax: 259.6, variants: { Na_pv: [7,259.6], Na_sv: [9,645.1], Na: [1,101.7] }, mass: 22.990, covR: 1.66, vdwR: 2.27, color: "#ab5cf2", mag: 0.0 },
    Mg: { rec: "Mg_pv", zval: 8,  enmax: 403.9, variants: { Mg_pv: [8,403.9], Mg: [2,200.0], Mg_sv: [10,495.7] }, mass: 24.305, covR: 1.41, vdwR: 1.73, color: "#16a34a", mag: 0.0 },
    Al: { rec: "Al",    zval: 3,  enmax: 240.3, variants: { Al: [3,240.3] }, mass: 26.982, covR: 1.21, vdwR: 1.84, color: "#94a3b8", mag: 0.0 },
    Si: { rec: "Si",    zval: 4,  enmax: 245.3, variants: { Si: [4,245.3], Si_h: [4,380.0] }, mass: 28.085, covR: 1.11, vdwR: 2.10, color: "#d97706", mag: 0.0 },
    P:  { rec: "P",     zval: 5,  enmax: 255.0, variants: { P: [5,255.0], P_h: [5,390.0] }, mass: 30.974, covR: 1.07, vdwR: 1.80, color: "#ea580c", mag: 0.0 },
    S:  { rec: "S",     zval: 6,  enmax: 258.7, variants: { S: [6,258.7], S_h: [6,402.7] }, mass: 32.06, covR: 1.05, vdwR: 1.80, color: "#eab308", mag: 0.0 },
    Cl: { rec: "Cl",    zval: 7,  enmax: 262.5, variants: { Cl: [7,262.5], Cl_h: [7,409.1] }, mass: 35.45, covR: 1.02, vdwR: 1.75, color: "#22c55e", mag: 0.0 },
    Ar: { rec: "Ar",    zval: 8,  enmax: 266.3, variants: { Ar: [8,266.3] }, mass: 39.948, covR: 1.06, vdwR: 1.88, color: "#80d1e3", mag: 0.0 },
    K:  { rec: "K_sv",  zval: 9,  enmax: 259.3, variants: { K_sv: [9,259.3], K_pv: [7,116.7] }, mass: 39.098, covR: 2.03, vdwR: 2.75, color: "#8f40d4", mag: 0.0 },
    Ca: { rec: "Ca_sv", zval: 10, enmax: 266.6, variants: { Ca_sv: [10,266.6], Ca_pv: [8,119.5] }, mass: 40.078, covR: 1.76, vdwR: 2.31, color: "#22c55e", mag: 0.0 },
    Sc: { rec: "Sc_sv", zval: 11, enmax: 222.8, variants: { Sc_sv: [11,222.8] }, mass: 44.956, covR: 1.70, vdwR: 2.11, color: "#e6e6e6", mag: 1.0 },
    Ti: { rec: "Ti_sv", zval: 12, enmax: 274.6, variants: { Ti_sv: [12,274.6], Ti_pv: [10,222.3], Ti: [4,178.3] }, mass: 47.867, covR: 1.60, vdwR: 2.00, color: "#9ca3af", mag: 1.0 },
    V:  { rec: "V_sv",  zval: 13, enmax: 263.7, variants: { V_sv: [13,263.7], V_pv: [11,263.7], V: [5,192.6] }, mass: 50.942, covR: 1.53, vdwR: 2.00, color: "#94a3b8", mag: 3.0 },
    Cr: { rec: "Cr_pv", zval: 12, enmax: 265.7, variants: { Cr_pv: [12,265.7], Cr: [6,227.1], Cr_sv: [14,394.6] }, mass: 51.996, covR: 1.39, vdwR: 2.00, color: "#60a5fa", mag: 4.0 },
    Mn: { rec: "Mn_pv", zval: 13, enmax: 269.9, variants: { Mn_pv: [13,269.9], Mn: [7,269.9], Mn_sv: [15,386.0] }, mass: 54.938, covR: 1.39, vdwR: 2.00, color: "#9333ea", mag: 5.0 },
    Fe: { rec: "Fe_pv", zval: 14, enmax: 293.2, variants: { Fe_pv: [14,293.2], Fe: [8,267.9], Fe_sv: [16,390.6] }, mass: 55.845, covR: 1.32, vdwR: 2.00, color: "#c2410c", mag: 4.0 },
    Co: { rec: "Co",    zval: 9,  enmax: 268.0, variants: { Co: [9,268.0], Co_pv: [15,271.2], Co_sv: [17,390.4] }, mass: 58.933, covR: 1.26, vdwR: 2.00, color: "#ec4899", mag: 3.0 },
    Ni: { rec: "Ni_pv", zval: 16, enmax: 367.9, variants: { Ni_pv: [16,367.9], Ni: [10,269.5] }, mass: 58.693, covR: 1.24, vdwR: 1.63, color: "#10b981", mag: 2.0 },
    Cu: { rec: "Cu_pv", zval: 17, enmax: 368.5, variants: { Cu_pv: [17,368.5], Cu: [11,295.4] }, mass: 63.546, covR: 1.32, vdwR: 1.40, color: "#b45309", mag: 0.5 },
    Zn: { rec: "Zn",    zval: 12, enmax: 276.7, variants: { Zn: [12,276.7] }, mass: 65.38, covR: 1.22, vdwR: 1.39, color: "#6366f1", mag: 0.0 },
    Ga: { rec: "Ga_d",  zval: 13, enmax: 282.7, variants: { Ga_d: [13,282.7], Ga: [3,134.7], Ga_h: [13,404.6] }, mass: 69.723, covR: 1.22, vdwR: 1.87, color: "#a16207", mag: 0.0 },
    Ge: { rec: "Ge_d",  zval: 14, enmax: 310.3, variants: { Ge_d: [14,310.3], Ge: [4,173.8], Ge_h: [14,410.2] }, mass: 72.630, covR: 1.20, vdwR: 2.11, color: "#4d7c0f", mag: 0.0 },
    As: { rec: "As",    zval: 5,  enmax: 208.7, variants: { As: [5,208.7], As_d: [15,286.3] }, mass: 74.922, covR: 1.19, vdwR: 1.85, color: "#a855f7", mag: 0.0 },
    Se: { rec: "Se",    zval: 6,  enmax: 211.6, variants: { Se: [6,211.6] }, mass: 78.971, covR: 1.20, vdwR: 1.90, color: "#f97316", mag: 0.0 },
    Br: { rec: "Br",    zval: 7,  enmax: 216.3, variants: { Br: [7,216.3] }, mass: 79.904, covR: 1.20, vdwR: 1.85, color: "#991b1b", mag: 0.0 },
    Kr: { rec: "Kr",    zval: 8,  enmax: 185.1, variants: { Kr: [8,185.1] }, mass: 83.798, covR: 1.16, vdwR: 2.02, color: "#5cb8d1", mag: 0.0 },
    Rb: { rec: "Rb_sv", zval: 9,  enmax: 220.4, variants: { Rb_sv: [9,220.4], Rb_pv: [7,121.9] }, mass: 85.468, covR: 2.20, vdwR: 3.03, color: "#702eb0", mag: 0.0 },
    Sr: { rec: "Sr_sv", zval: 10, enmax: 229.4, variants: { Sr_sv: [10,229.4] }, mass: 87.62, covR: 1.95, vdwR: 2.49, color: "#15803d", mag: 0.0 },
    Y:  { rec: "Y_sv",  zval: 11, enmax: 202.6, variants: { Y_sv: [11,202.6] }, mass: 88.906, covR: 1.90, vdwR: 2.19, color: "#06b6d4", mag: 0.5 },
    Zr: { rec: "Zr_sv", zval: 12, enmax: 229.9, variants: { Zr_sv: [12,229.9] }, mass: 91.224, covR: 1.75, vdwR: 2.06, color: "#22d3ee", mag: 0.5 },
    Nb: { rec: "Nb_sv", zval: 13, enmax: 293.2, variants: { Nb_sv: [13,293.2], Nb_pv: [11,208.6] }, mass: 92.906, covR: 1.64, vdwR: 2.07, color: "#0ea5e9", mag: 1.0 },
    Mo: { rec: "Mo_pv", zval: 12, enmax: 224.6, variants: { Mo_pv: [12,224.6], Mo_sv: [14,242.8], Mo: [6,224.6] }, mass: 95.95, covR: 1.54, vdwR: 2.09, color: "#0d9488", mag: 2.0 },
    Tc: { rec: "Tc_pv", zval: 13, enmax: 263.7, variants: { Tc_pv: [13,263.7], Tc: [7,228.5] }, mass: 98.0, covR: 1.47, vdwR: 2.09, color: "#14b8a6", mag: 2.0 },
    Ru: { rec: "Ru_pv", zval: 14, enmax: 240.0, variants: { Ru_pv: [14,240.0], Ru: [8,213.3] }, mass: 101.07, covR: 1.46, vdwR: 2.07, color: "#0f766e", mag: 2.0 },
    Rh: { rec: "Rh_pv", zval: 15, enmax: 247.4, variants: { Rh_pv: [15,247.4], Rh: [9,229.0] }, mass: 102.91, covR: 1.42, vdwR: 1.95, color: "#047857", mag: 1.0 },
    Pd: { rec: "Pd",    zval: 10, enmax: 250.9, variants: { Pd: [10,250.9], Pd_pv: [16,250.9] }, mass: 106.42, covR: 1.39, vdwR: 1.63, color: "#065f46", mag: 0.5 },
    Ag: { rec: "Ag",    zval: 11, enmax: 249.8, variants: { Ag: [11,249.8], Ag_pv: [17,298.0] }, mass: 107.87, covR: 1.45, vdwR: 1.72, color: "#cbd5e1", mag: 0.0 },
    Cd: { rec: "Cd",    zval: 12, enmax: 274.3, variants: { Cd: [12,274.3] }, mass: 112.41, covR: 1.44, vdwR: 1.58, color: "#facc15", mag: 0.0 },
    In: { rec: "In_d",  zval: 13, enmax: 239.2, variants: { In_d: [13,239.2], In: [3,95.9] }, mass: 114.82, covR: 1.42, vdwR: 1.93, color: "#a16207", mag: 0.0 },
    Sn: { rec: "Sn_d",  zval: 14, enmax: 241.1, variants: { Sn_d: [14,241.1], Sn: [4,103.2] }, mass: 118.71, covR: 1.39, vdwR: 2.17, color: "#64748b", mag: 0.0 },
    Sb: { rec: "Sb",    zval: 5,  enmax: 172.1, variants: { Sb: [5,172.1] }, mass: 121.76, covR: 1.39, vdwR: 2.06, color: "#7e22ce", mag: 0.0 },
    Te: { rec: "Te",    zval: 6,  enmax: 175.0, variants: { Te: [6,175.0] }, mass: 127.60, covR: 1.38, vdwR: 2.06, color: "#b45309", mag: 0.0 },
    I:  { rec: "I",     zval: 7,  enmax: 175.6, variants: { I: [7,175.6] }, mass: 126.90, covR: 1.39, vdwR: 1.98, color: "#6b21a8", mag: 0.0 },
    Xe: { rec: "Xe",    zval: 8,  enmax: 152.9, variants: { Xe: [8,152.9] }, mass: 131.29, covR: 1.40, vdwR: 2.16, color: "#429eb0", mag: 0.0 },
    Cs: { rec: "Cs_sv", zval: 9,  enmax: 220.3, variants: { Cs_sv: [9,220.3] }, mass: 132.91, covR: 2.44, vdwR: 3.43, color: "#57178f", mag: 0.0 },
    Ba: { rec: "Ba_sv", zval: 10, enmax: 187.2, variants: { Ba_sv: [10,187.2] }, mass: 137.33, covR: 2.15, vdwR: 2.68, color: "#16a34a", mag: 0.0 },
    La: { rec: "La",    zval: 11, enmax: 219.3, variants: { La: [11,219.3], La_s: [9,137.0] }, mass: 138.91, covR: 2.07, vdwR: 2.40, color: "#38bdf8", mag: 1.0 },
    Ce: { rec: "Ce",    zval: 12, enmax: 273.0, variants: { Ce: [12,273.0], Ce_3: [9,200.0] }, mass: 140.12, covR: 2.04, vdwR: 2.35, color: "#fde047", mag: 2.0 },
    Pr: { rec: "Pr_3",  zval: 9,  enmax: 200.0, variants: { Pr_3: [9,200.0], Pr: [13,273.6] }, mass: 140.91, covR: 2.03, vdwR: 2.39, color: "#d9ffc7", mag: 3.0 },
    Nd: { rec: "Nd_3",  zval: 9,  enmax: 182.2, variants: { Nd_3: [9,182.2], Nd: [14,253.4] }, mass: 144.24, covR: 2.01, vdwR: 2.29, color: "#c7ffc7", mag: 4.0 },
    Sm: { rec: "Sm_3",  zval: 9,  enmax: 180.0, variants: { Sm_3: [9,180.0], Sm: [16,253.0] }, mass: 150.36, covR: 1.98, vdwR: 2.29, color: "#8fffc7", mag: 5.0 },
    Eu: { rec: "Eu_2",  zval: 8,  enmax: 165.0, variants: { Eu_2: [8,165.0], Eu_3: [9,180.0], Eu: [17,250.3] }, mass: 151.96, covR: 1.98, vdwR: 2.33, color: "#61ffc7", mag: 7.0 },
    Gd: { rec: "Gd_3",  zval: 9,  enmax: 154.0, variants: { Gd_3: [9,154.0], Gd: [18,255.9] }, mass: 157.25, covR: 1.96, vdwR: 2.37, color: "#45ffc7", mag: 7.0 },
    Tb: { rec: "Tb_3",  zval: 9,  enmax: 154.0, variants: { Tb_3: [9,154.0] }, mass: 158.93, covR: 1.94, vdwR: 2.21, color: "#30ffc7", mag: 6.0 },
    Dy: { rec: "Dy_3",  zval: 9,  enmax: 156.0, variants: { Dy_3: [9,156.0] }, mass: 162.50, covR: 1.92, vdwR: 2.29, color: "#1fffc7", mag: 5.0 },
    Er: { rec: "Er_3",  zval: 9,  enmax: 155.0, variants: { Er_3: [9,155.0] }, mass: 167.26, covR: 1.89, vdwR: 2.32, color: "#00e675", mag: 3.0 },
    Yb: { rec: "Yb_2",  zval: 8,  enmax: 147.0, variants: { Yb_2: [8,147.0], Yb_3: [9,155.0] }, mass: 173.05, covR: 1.87, vdwR: 2.26, color: "#00bf38", mag: 0.0 },
    Lu: { rec: "Lu_3",  zval: 9,  enmax: 155.0, variants: { Lu_3: [9,155.0], Lu: [25,254.0] }, mass: 174.97, covR: 1.87, vdwR: 2.21, color: "#00ab24", mag: 0.0 },
    Hf: { rec: "Hf_pv", zval: 10, enmax: 220.3, variants: { Hf_pv: [10,220.3], Hf_sv: [12,237.4], Hf: [4,220.3] }, mass: 178.49, covR: 1.75, vdwR: 2.12, color: "#38bdf8", mag: 0.5 },
    Ta: { rec: "Ta_pv", zval: 11, enmax: 223.7, variants: { Ta_pv: [11,223.7], Ta: [5,223.7] }, mass: 180.95, covR: 1.70, vdwR: 2.17, color: "#0284c7", mag: 0.5 },
    W:  { rec: "W_sv",  zval: 14, enmax: 223.1, variants: { W_sv: [14,223.1], W_pv: [12,223.1], W: [6,223.1] }, mass: 183.84, covR: 1.62, vdwR: 2.10, color: "#0369a1", mag: 1.0 },
    Re: { rec: "Re_pv", zval: 13, enmax: 226.2, variants: { Re_pv: [13,226.2], Re: [7,226.2] }, mass: 186.21, covR: 1.51, vdwR: 2.05, color: "#1d4ed8", mag: 2.0 },
    Os: { rec: "Os_pv", zval: 14, enmax: 228.0, variants: { Os_pv: [14,228.0], Os: [8,228.0] }, mass: 190.23, covR: 1.44, vdwR: 2.00, color: "#1e40af", mag: 2.0 },
    Ir: { rec: "Ir",    zval: 9,  enmax: 210.9, variants: { Ir: [9,210.9] }, mass: 192.22, covR: 1.41, vdwR: 2.00, color: "#1e3a8a", mag: 1.0 },
    Pt: { rec: "Pt",    zval: 10, enmax: 230.3, variants: { Pt: [10,230.3], Pt_pv: [16,294.5] }, mass: 195.08, covR: 1.36, vdwR: 1.75, color: "#cbd5e1", mag: 0.5 },
    Au: { rec: "Au",    zval: 11, enmax: 229.9, variants: { Au: [11,229.9] }, mass: 196.97, covR: 1.36, vdwR: 1.66, color: "#eab308", mag: 0.0 },
    Hg: { rec: "Hg",    zval: 12, enmax: 233.2, variants: { Hg: [12,233.2] }, mass: 200.59, covR: 1.32, vdwR: 1.55, color: "#94a3b8", mag: 0.0 },
    Tl: { rec: "Tl_d",  zval: 13, enmax: 237.4, variants: { Tl_d: [13,237.4], Tl: [3,90.1] }, mass: 204.38, covR: 1.45, vdwR: 1.96, color: "#9a3412", mag: 0.0 },
    Pb: { rec: "Pb_d",  zval: 14, enmax: 237.8, variants: { Pb_d: [14,237.8], Pb: [4,98.0] }, mass: 207.2, covR: 1.46, vdwR: 2.02, color: "#475569", mag: 0.0 },
    Bi: { rec: "Bi_d",  zval: 15, enmax: 242.8, variants: { Bi_d: [15,242.8], Bi: [5,105.0] }, mass: 208.98, covR: 1.48, vdwR: 2.07, color: "#9333ea", mag: 0.0 },
    Th: { rec: "Th",    zval: 12, enmax: 247.4, variants: { Th: [12,247.4] }, mass: 232.04, covR: 2.06, vdwR: 2.40, color: "#00baff", mag: 2.0 },
    U:  { rec: "U",     zval: 14, enmax: 252.9, variants: { U: [14,252.9] }, mass: 238.03, covR: 1.96, vdwR: 1.86, color: "#008fff", mag: 3.0 },
    Pu: { rec: "Pu",    zval: 16, enmax: 254.0, variants: { Pu: [16,254.0] }, mass: 244.0, covR: 1.87, vdwR: 2.40, color: "#006bff", mag: 5.0 }
  };

  function getPawInfo(sym) {
    const clean = String(sym || "").trim().replace(/[^A-Za-z]/g, "");
    const key = clean ? clean[0].toUpperCase() + clean.slice(1).toLowerCase() : "X";
    if (PAW_DB[key]) return { symbol: key, ...PAW_DB[key] };
    return {
      symbol: key,
      rec: key,
      zval: 4,
      enmax: 300.0,
      variants: { [key]: [4, 300.0] },
      mass: 50.0,
      covR: 1.35,
      vdwR: 1.90,
      color: "#94a3b8",
      mag: 0.0
    };
  }

  function getPawVariantMeta(sym, variantName) {
    const info = getPawInfo(sym);
    const name = variantName && info.variants[variantName] ? variantName : info.rec;
    const pair = info.variants[name] || [info.zval, info.enmax];
    return { variant: name, zval: pair[0], enmax: pair[1] };
  }

  // Built-in Publication-Grade Demo Structures for VaspAn
  const DEMO_STRUCTURES = {
    janus_mosse_2d: {
      id: "janus_mosse_2d",
      name: "Janus MoSSe 2D Monolayer (P3m1, 18 Å Vacuum)",
      preset: "efield_2d",
      description: "Asymmetric 2D Janus transition-metal dichalcogenide monolayer with intrinsic out-of-plane dipole, strong SOC valley splitting, and 18 Å vacuum.",
      poscar: `Janus MoSSe 2D Monolayer (P3m1)
1.00000000000000
   3.2280000000000002    0.0000000000000000    0.0000000000000000
  -1.6140000000000001    2.7955300034161678    0.0000000000000000
   0.0000000000000000    0.0000000000000000   21.2000000000000000
Mo  S  Se
 1  1  1
Direct
  0.3333333333333333  0.6666666666666666  0.5000000000000000
  0.6666666666666666  0.3333333333333333  0.5738000000000000
  0.6666666666666666  0.3333333333333333  0.4198000000000000
`
    },
    si_diamond: {
      id: "si_diamond",
      name: "Bulk Silicon Diamond (Fd-3m, 8 Atoms)",
      preset: "relax_bulk",
      description: "Conventional diamond-cubic Si cell (a = 5.431 Å) — standard benchmark for relaxation, bands, DOS, optics, and elastic constants.",
      poscar: `Bulk Silicon Diamond (Fd-3m)
1.00000000000000
   5.4310000000000000    0.0000000000000000    0.0000000000000000
   0.0000000000000000    5.4310000000000000    0.0000000000000000
   0.0000000000000000    0.0000000000000000    5.4310000000000000
Si
 8
Direct
  0.0000000000000000  0.0000000000000000  0.0000000000000000
  0.0000000000000000  0.5000000000000000  0.5000000000000000
  0.5000000000000000  0.0000000000000000  0.5000000000000000
  0.5000000000000000  0.5000000000000000  0.0000000000000000
  0.2500000000000000  0.2500000000000000  0.2500000000000000
  0.2500000000000000  0.7500000000000000  0.7500000000000000
  0.7500000000000000  0.2500000000000000  0.7500000000000000
  0.7500000000000000  0.7500000000000000  0.2500000000000000
`
    },
    batio3_p4mm: {
      id: "batio3_p4mm",
      name: "Ferroelectric BaTiO3 Perovskite (P4mm)",
      preset: "elastic_berry",
      description: "Tetragonal ferroelectric BaTiO3 perovskite with off-center Ti displacement for Berry phase polarization and piezoelectric/elastic calculations.",
      poscar: `Ferroelectric BaTiO3 (P4mm)
1.00000000000000
   3.9920000000000000    0.0000000000000000    0.0000000000000000
   0.0000000000000000    3.9920000000000000    0.0000000000000000
   0.0000000000000000    0.0000000000000000    4.0360000000000000
Ba  Ti  O
 1  1  3
Direct
  0.0000000000000000  0.0000000000000000  0.0000000000000000
  0.5000000000000000  0.5000000000000000  0.5140000000000000
  0.5000000000000000  0.5000000000000000  0.9770000000000000
  0.5000000000000000  0.0000000000000000  0.4860000000000000
  0.0000000000000000  0.5000000000000000  0.4860000000000000
`
    },
    fe3gete2_2d: {
      id: "fe3gete2_2d",
      name: "Ferromagnetic Fe3GeTe2 2D Monolayer (P-6m2)",
      preset: "soc_noncol",
      description: "2D itinerant vdW ferromagnet monolayer (6 atoms/cell) ideal for spin-polarized, DFT+U, and non-collinear SOC MAE calculations.",
      poscar: `Fe3GeTe2 2D Monolayer
1.00000000000000
   4.0120000000000000    0.0000000000000000    0.0000000000000000
  -2.0060000000000000    3.4744947834181590    0.0000000000000000
   0.0000000000000000    0.0000000000000000   22.0000000000000000
Fe  Ge  Te
 3  1  2
Direct
  0.0000000000000000  0.0000000000000000  0.4430000000000000
  0.0000000000000000  0.0000000000000000  0.5570000000000000
  0.3333333333333333  0.6666666666666666  0.5000000000000000
  0.6666666666666666  0.3333333333333333  0.5000000000000000
  0.6666666666666666  0.3333333333333333  0.3820000000000000
  0.6666666666666666  0.3333333333333333  0.6180000000000000
`
    },
    mosi2n2p2_2d: {
      id: "mosi2n2p2_2d",
      name: "Janus MoSi2N2P2 2D Septuple-Layer (P3m1)",
      preset: "relax_2d",
      description: "2D Janus MA2Z4 family monolayer combining Si-N and Si-P outer sublayers with strong piezoelectric and spin-valley coupling.",
      poscar: `Janus MoSi2N2P2 2D Monolayer
1.00000000000000
   3.1480000000000001    0.0000000000000000    0.0000000000000000
  -1.5740000000000001    2.7262479711134130    0.0000000000000000
   0.0000000000000000    0.0000000000000000   24.0000000000000000
Mo  Si  N  P
 1  2  2  2
Direct
  0.3333333333333333  0.6666666666666666  0.5000000000000000
  0.6666666666666666  0.3333333333333333  0.6260000000000000
  0.6666666666666666  0.3333333333333333  0.3380000000000000
  0.6666666666666666  0.3333333333333333  0.5530000000000000
  0.0000000000000000  0.0000000000000000  0.6540000000000000
  0.6666666666666666  0.3333333333333333  0.4310000000000000
  0.0000000000000000  0.0000000000000000  0.2850000000000000
`
    }
  };

  global.VASPAN_PAW_DATA = {
    PAW_DB,
    DEMO_STRUCTURES,
    getPawInfo,
    getPawVariantMeta
  };
})(typeof window !== "undefined" ? window : globalThis);
