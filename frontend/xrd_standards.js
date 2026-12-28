// ============================================================================
// Certified NIST & Crystallographic Benchmark Standards Catalog (v380)
// Categorized into clean optgroups for #xrd-demo-select:
//   1. NIST Instrument Standards (SRM 660c LaB6, SRM 676a Al2O3, SRM 640f Si,
//      SRM 674b CeO2)
//   2. Microstructure & Anisotropy Demos (Tetragonal BaTiO3, 2H-MoS2,
//      1L-MoS2 DFT Vacuum Slab, Bi0.5Na0.5TiO3 Mixed Occupancy)
//   3. Quantitative Multi-Phase & Calibration Demos (TiO2 Anatase vs Rutile,
//      BaTiO3 Pm-3m vs P4mm)
// ============================================================================

(function (globalScope) {
  "use strict";

  const XRD_STANDARD_GROUPS = [
    {
      label: "NIST Instrument Standards",
      items: [
        { key: "si_srm640f",    label: "Si — NIST SRM 640f (Fd-3m, Line Position)" },
        { key: "lab6_srm660c",  label: "LaB₆ — NIST SRM 660c (Pm-3m, IRF Profile)" },
        { key: "al2o3_srm676a", label: "α-Al₂O₃ Corundum — NIST SRM 676a (R-3c, QPA/I)" },
        { key: "ceo2_srm674b",  label: "CeO₂ — NIST SRM 674b (Fm-3m, High-2θ / Size–Strain)" }
      ]
    },
    {
      label: "Microstructure & Anisotropy Demos",
      items: [
        { key: "batio3_tet",          label: "Tetragonal BaTiO₃ (P4mm, (002)/(200) Split)" },
        { key: "mos2_2h",             label: "2H-MoS₂ (P6₃/mmc, Basal (001) Texture)" },
        { key: "bnt_disordered",      label: "Bi₀.₅Na₀.₅TiO₃ (Mixed A-Site Occupancy & Ions)" },
        { key: "mos2_monolayer_slab", label: "1L-MoS₂ DFT Vacuum Slab (c = 20 Å, 2D Filter)" }
      ]
    },
    {
      label: "Quantitative Multi-Phase & Calibration Demos",
      items: [
        { key: "tio2_phases", label: "TiO₂ Polymorphs (Anatase I4₁/amd vs. Rutile P4₂/mnm)" },
        { key: "batio3_fe",   label: "BaTiO₃ Phase Transition (Cubic Pm-3m vs. Tetragonal P4mm)" }
      ]
    }
  ];

  const XRD_DEMO_CIFS = {
    // 1. Si — NIST SRM 640f (Fd-3m, No. 227, origin choice 2, a = 5.431144 A)
    // Explicit Hall symbol -F 4vw 2vw 3 ensures origin choice 2 (8a at 1/8,1/8,1/8 -> Z = 8 atoms).
    si_srm640f: [
      {
        name: "Si (NIST SRM 640f)",
        xVal: 0,
        recommended2tMax: 110,
        cif: `data_Si_SRM640f
_chemical_name_common 'Silicon — NIST SRM 640f Line Position Standard'
_chemical_formula_sum 'Si8'
_cell_length_a 5.431144
_cell_length_b 5.431144
_cell_length_c 5.431144
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 227
_symmetry_space_group_name_H-M 'F d -3 m :2'
_space_group_name_Hall '-F 4vw 2vw 3'
_cell_formula_units_Z 8
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Si1 Si 8a 0.125000 0.125000 0.125000 1.0 0.46`
      }
    ],

    // 2. LaB6 — NIST SRM 660c (Pm-3m, No. 221, a = 4.156826 A)
    lab6_srm660c: [
      {
        name: "LaB6 (NIST SRM 660c)",
        xVal: 0,
        recommended2tMax: 120,
        cif: `data_LaB6_SRM660c
_chemical_name_common 'Lanthanum Hexaboride — NIST SRM 660c Profile Standard'
_chemical_formula_sum 'La1 B6'
_cell_length_a 4.156826
_cell_length_b 4.156826
_cell_length_c 4.156826
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 221
_symmetry_space_group_name_H-M 'P m -3 m'
_space_group_name_Hall '-P 4 2 3'
_cell_formula_units_Z 1
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
La1 La3+ 1a 0.000000 0.000000 0.000000 1.0 0.45
B1  B    6f 0.500000 0.500000 0.199600 1.0 0.35`
      }
    ],

    // 3. alpha-Al2O3 Corundum — NIST SRM 676a (R-3c, No. 167, hexagonal setting, Z = 6)
    al2o3_srm676a: [
      {
        name: "alpha-Al2O3 (NIST SRM 676a)",
        xVal: 0,
        recommended2tMax: 110,
        cif: `data_Al2O3_SRM676a
_chemical_name_common 'Alpha-Alumina Corundum — NIST SRM 676a QPA Standard'
_chemical_formula_sum 'Al2 O3'
_cell_length_a 4.75920
_cell_length_b 4.75920
_cell_length_c 12.99180
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number 167
_symmetry_space_group_name_H-M 'R -3 c'
_space_group_name_Hall '-R 3 2"c'
_cell_formula_units_Z 6
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Al1 Al3+ 12c 0.000000 0.000000 0.352200 1.0 0.28
O1  O2-  18e 0.306200 0.000000 0.250000 1.0 0.32`
      }
    ],

    // 4. CeO2 — NIST SRM 674b (Fm-3m, No. 225, Fluorite Cubic, a = 5.41165 A)
    ceo2_srm674b: [
      {
        name: "CeO2 (NIST SRM 674b)",
        xVal: 0,
        recommended2tMax: 130,
        recommendedAnode: "Cu_Ka",
        cif: `data_CeO2_SRM674b
_chemical_name_common 'Cerium Dioxide — NIST SRM 674b High-Angle Standard'
_chemical_formula_sum 'Ce4 O8'
_cell_length_a 5.41165
_cell_length_b 5.41165
_cell_length_c 5.41165
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 225
_symmetry_space_group_name_H-M 'F m -3 m'
_space_group_name_Hall '-F 4 2 3'
_cell_formula_units_Z 4
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Ce1 Ce4+ 4a 0.000000 0.000000 0.000000 1.0 0.35
O1  O2-  8c 0.250000 0.250000 0.250000 1.0 0.55`
      }
    ],

    // 5. Tetragonal BaTiO3 (P4mm, No. 99, a = 3.994 A, c = 4.038 A)
    batio3_tet: [
      {
        name: "BaTiO3 Tetragonal (P4mm)",
        xVal: 300,
        recommended2tMax: 90,
        cif: `data_BaTiO3_Tetragonal
_chemical_name_common 'Tetragonal Barium Titanate (Peak-Splitting Benchmark)'
_chemical_formula_sum 'Ba Ti O3'
_cell_length_a 3.9940
_cell_length_b 3.9940
_cell_length_c 4.0380
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 99
_symmetry_space_group_name_H-M 'P 4 m m'
_space_group_name_Hall 'P 4 -2'
_cell_formula_units_Z 1
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Ba1 Ba2+ 1a 0.000000 0.000000 0.000000 1.0 0.48
Ti1 Ti4+ 1b 0.500000 0.500000 0.514000 1.0 0.42
O1  O2-  1b 0.500000 0.500000 -0.024000 1.0 0.65
O2  O2-  2c 0.500000 0.000000 0.486000 1.0 0.65`
      }
    ],

    // 6. 2H-MoS2 (P6_3/mmc, No. 194, a = 3.161 A, c = 12.295 A)
    mos2_2h: [
      {
        name: "2H-MoS2 (P6_3/mmc)",
        xVal: 0,
        recommended2tMax: 90,
        recommendedMarchR: 0.55,
        cif: `data_2H_MoS2
_chemical_name_common '2H Molybdenum Disulfide (Layered Preferred Orientation)'
_chemical_formula_sum 'Mo2 S4'
_cell_length_a 3.1610
_cell_length_b 3.1610
_cell_length_c 12.2950
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number 194
_symmetry_space_group_name_H-M 'P 63/m m c'
_space_group_name_Hall '-P 6c 2c'
_cell_formula_units_Z 2
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Mo1 Mo4+ 2c 0.333333 0.666667 0.250000 1.0 0.45
S1  S2-  4f 0.333333 0.666667 0.621000 1.0 0.60`
      }
    ],

    // 7. Mixed-Occupancy Solid Solution: Bi0.5Na0.5TiO3 (Pseudocubic Pm-3m)
    bnt_disordered: [
      {
        name: "Bi0.5Na0.5TiO3 (Mixed A-site)",
        xVal: 0,
        recommended2tMax: 90,
        cif: `data_BNT_Disordered
_chemical_name_common 'Bismuth Sodium Titanate (Mixed A-Site Occupancy)'
_chemical_formula_sum 'Bi0.5 Na0.5 Ti O3'
_cell_length_a 3.8910
_cell_length_b 3.8910
_cell_length_c 3.8910
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 221
_symmetry_space_group_name_H-M 'P m -3 m'
_space_group_name_Hall '-P 4 2 3'
_cell_formula_units_Z 1
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Bi1 Bi3+ 1a 0.000000 0.000000 0.000000 0.50 0.90
Na1 Na+  1a 0.000000 0.000000 0.000000 0.50 0.90
Ti1 Ti4+ 1b 0.500000 0.500000 0.500000 1.00 0.50
O1  O2-  3c 0.500000 0.500000 0.000000 1.00 0.75`
      }
    ],

    // 8. Monolayer 1L-MoS2 DFT Vacuum Slab (c = 20.0 A -> 16.87 A vacuum gap!)
    mos2_monolayer_slab: [
      {
        name: "1L-MoS2 DFT Slab (c=20 Å)",
        xVal: 0,
        recommended2tMax: 90,
        cif: `data_1L_MoS2_Slab
_chemical_name_common 'Monolayer MoS2 DFT Vacuum Slab (16.8 A Vacuum)'
_chemical_formula_sum 'Mo S2'
_cell_length_a 3.1610
_cell_length_b 3.1610
_cell_length_c 20.0000
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number 187
_symmetry_space_group_name_H-M 'P -6 m 2'
_space_group_name_Hall 'P -6 2'
_cell_formula_units_Z 1
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Mo1 Mo4+ 1a 0.333333 0.666667 0.500000 1.0 0.45
S1  S2-  2i 0.666667 0.333333 0.578200 1.0 0.60`
      }
    ],

    // 9. TiO2 Polymorphs (Anatase vs Rutile)
    tio2_phases: [
      {
        name: "TiO2 Anatase (I41/amd)",
        xVal: 1,
        cif: `data_TiO2_Anatase
_chemical_name_common 'Titanium Dioxide (Anatase)'
_chemical_formula_sum 'Ti4 O8'
_cell_length_a 3.7845
_cell_length_b 3.7845
_cell_length_c 9.5143
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 141
_symmetry_space_group_name_H-M 'I 41/a m d :1'
_cell_formula_units_Z 4
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Ti1 Ti4+ 4a 0.0000 0.0000 0.0000 1.0 0.45
O1  O2-  8e 0.0000 0.0000 0.2081 1.0 0.60`
      },
      {
        name: "TiO2 Rutile (P42/mnm)",
        xVal: 2,
        cif: `data_TiO2_Rutile
_chemical_name_common 'Titanium Dioxide (Rutile)'
_chemical_formula_sum 'Ti2 O4'
_cell_length_a 4.5937
_cell_length_b 4.5937
_cell_length_c 2.9587
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 136
_symmetry_space_group_name_H-M 'P 42/m n m'
_cell_formula_units_Z 2
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Ti1 Ti4+ 2a 0.0000 0.0000 0.0000 1.0 0.45
O1  O2-  4f 0.3053 0.3053 0.0000 1.0 0.60`
      }
    ],

    // 10. BaTiO3 Cubic vs Tetragonal Transition
    batio3_fe: [
      {
        name: "BaTiO3 Cubic (Pm-3m)",
        xVal: 400,
        cif: `data_BaTiO3_Cubic
_chemical_name_common 'Barium Titanate (Cubic Paraelectric)'
_chemical_formula_sum 'Ba Ti O3'
_cell_length_a 4.0090
_cell_length_b 4.0090
_cell_length_c 4.0090
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 221
_symmetry_space_group_name_H-M 'P m -3 m'
_cell_formula_units_Z 1
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Ba1 Ba2+ 1a 0.0000 0.0000 0.0000 1.0 0.55
Ti1 Ti4+ 1b 0.5000 0.5000 0.5000 1.0 0.48
O1  O2-  3c 0.5000 0.5000 0.0000 1.0 0.72`
      },
      {
        name: "BaTiO3 Tetragonal (P4mm)",
        xVal: 300,
        cif: `data_BaTiO3_Tetragonal
_chemical_name_common 'Barium Titanate (Tetragonal Ferroelectric)'
_chemical_formula_sum 'Ba Ti O3'
_cell_length_a 3.9940
_cell_length_b 3.9940
_cell_length_c 4.0380
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 99
_symmetry_space_group_name_H-M 'P 4 m m'
_cell_formula_units_Z 1
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_wyckoff_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
_atom_site_B_iso_or_equiv
Ba1 Ba2+ 1a 0.0000 0.0000 0.0000 1.0 0.48
Ti1 Ti4+ 1b 0.5000 0.5000 0.5140 1.0 0.42
O1  O2-  1b 0.5000 0.5000 -0.0240 1.0 0.65
O2  O2-  2c 0.5000 0.0000 0.4860 1.0 0.65`
      }
    ]
  };

  // Backwards-compatible aliases
  XRD_DEMO_CIFS.si_diamond = XRD_DEMO_CIFS.si_srm640f;
  XRD_DEMO_CIFS.al2o3_corundum = XRD_DEMO_CIFS.al2o3_srm676a;

  globalScope.XRD_STANDARD_GROUPS = XRD_STANDARD_GROUPS;
  globalScope.XRD_DEMO_CIFS = XRD_DEMO_CIFS;
})(typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : globalThis));
