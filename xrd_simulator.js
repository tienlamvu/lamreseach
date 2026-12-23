// ============================================================================
// X-Ray Diffraction (XRD) Simulator & Crystallographic Phase Analyzer (v284)
// Computes kinematical powder & textured XRD patterns using verified IUCr Vol. C
// Waasmaier-Kirfel (1995) X-ray atomic form factors (Z = 1..98), exact metric
// tensor d_hkl, complex structure factors F_hkl, Lorentz-Polarization factors,
// March-Dollase preferred orientation, Pseudo-Voigt / Caglioti + Scherrer +
// Williamson-Hall peak profiles, 2D Debye-Scherrer / SAED reciprocal maps,
// and experimental vs. simulated profile residuals (R_p, R_wp, cos theta).
// ============================================================================

const XRD_ANODE_PRESETS = {
  Cu_Ka1: { label: "Cu Kα₁", ka1: 1.54059, ka2: null, ratio: 0, target: "Cu" },
  Cu_Ka:  { label: "Cu Kα₁₊₂ (2:1)", ka1: 1.54059, ka2: 1.54443, ratio: 0.5, target: "Cu" },
  Mo_Ka1: { label: "Mo Kα₁", ka1: 0.70932, ka2: null, ratio: 0, target: "Mo" },
  Co_Ka1: { label: "Co Kα₁", ka1: 1.78901, ka2: null, ratio: 0, target: "Co" },
  Fe_Ka1: { label: "Fe Kα₁", ka1: 1.93604, ka2: null, ratio: 0, target: "Fe" },
  Cr_Ka1: { label: "Cr Kα₁", ka1: 2.28976, ka2: null, ratio: 0, target: "Cr" },
  Ag_Ka1: { label: "Ag Kα₁", ka1: 0.55942, ka2: null, ratio: 0, target: "Ag" },
  synchrotron: { label: "Synchrotron", ka1: 1.00000, ka2: null, ratio: 0, target: "Synch" },
  custom: { label: "Custom λ", ka1: 1.54059, ka2: null, ratio: 0, target: "Custom" }
};

// Verified Waasmaier & Kirfel (1995), Acta Cryst. A51, 416 neutral atom X-ray
// form factors f0(s) = c + sum_{k=1..5} a_k * exp(-b_k * s^2), s = sin(theta)/lambda.
// Array format per element: [a1, a2, a3, a4, a5, c, b1, b2, b3, b4, b5], Z=1..98.
const XRD_WAAS_KIRF_98 = {"H":[0.413048,0.294953,0.187491,0.080701,0.023736,4.9e-05,15.569946,32.398468,5.711404,61.889874,1.334118],"He":[0.732354,0.753896,0.283819,0.190003,0.039139,0.000487,11.553918,4.595831,1.546299,26.463964,0.377523],"Li":[0.974637,0.158472,0.811855,0.262416,0.790108,0.002542,4.334946,0.342451,97.102966,201.363831,1.409234],"Be":[1.533712,0.638283,0.601052,0.106139,1.118414,0.002511,42.662079,0.59542,99.106499,0.15134,1.843093],"B":[2.085185,1.06458,1.062788,0.140515,0.641784,0.003823,23.494068,1.137894,61.238976,0.114886,0.399036],"C":[2.657506,1.078079,1.490909,-4.24107,0.713791,4.297983,14.780758,0.776775,42.086842,-0.000294,0.239535],"N":[11.89378,3.277479,1.858092,0.858927,0.912985,-11.804902,0.000158,10.232723,30.34469,0.656065,0.217287],"O":[2.960427,2.508818,0.637853,0.722838,1.142756,0.027014,14.182259,5.936858,0.112726,34.958481,0.39024],"F":[3.511943,2.772244,0.678385,0.915159,1.089261,0.032557,10.687859,4.380466,0.093982,27.255203,0.313066],"Ne":[4.183749,2.905726,0.520513,1.135641,1.228065,0.025576,8.175457,3.252536,0.063295,21.81391,0.224952],"Na":[4.910127,3.081783,1.262067,1.098938,0.560991,0.079712,3.281434,9.119178,0.102763,132.013947,0.405878],"Mg":[4.708971,1.194814,1.558157,1.170413,3.239403,0.126842,4.875207,108.506081,0.111516,48.292408,1.928171],"Al":[4.730796,2.313951,1.54198,1.117564,3.154754,0.139509,3.628931,43.051167,0.09596,108.932388,1.555918],"Si":[5.275329,3.191038,1.511514,1.356849,2.519114,0.145073,2.631338,33.730728,0.081119,86.288643,1.170087],"P":[1.950541,4.14693,1.49456,1.522042,5.729711,0.155233,0.908139,27.044952,0.07128,67.520187,1.981173],"S":[6.372157,5.154568,1.473732,1.635073,1.209372,0.154722,1.514347,22.092527,0.061373,55.445175,0.646925],"Cl":[1.446071,6.870609,6.151801,1.750347,0.634168,0.146773,0.052357,1.193165,18.343416,46.398396,0.401005],"Ar":[7.188004,6.638454,0.45418,1.929593,1.523654,0.265954,0.956221,15.339877,15.339862,39.043823,0.062409],"K":[8.163991,7.146945,1.07014,0.877316,1.486434,0.253614,12.816323,0.808945,210.327011,39.597652,0.052821],"Ca":[8.593655,1.477324,1.436254,1.182839,7.113258,0.196255,10.460644,0.041891,81.390381,169.847839,0.688098],"Sc":[1.476566,1.487278,1.600187,9.177463,7.09975,0.157765,53.131023,0.035325,137.319489,9.098031,0.602102],"Ti":[9.818524,1.522646,1.703101,1.768774,7.082555,0.102473,8.001879,0.029763,39.885422,120.157997,0.532405],"V":[10.473575,1.547881,1.986381,1.865616,7.05625,0.067744,7.08194,0.02604,31.909672,108.022842,0.474882],"Cr":[11.007069,1.555477,2.985293,1.347855,7.034779,0.06551,6.366281,0.023987,23.244839,105.774498,0.429369],"Mn":[11.709542,1.733414,2.673141,2.023368,7.00318,-0.147293,5.59712,0.0178,21.78842,89.517914,0.383054],"Fe":[12.311098,1.876623,3.066177,2.070451,6.975185,-0.304931,5.009415,0.014461,18.74304,82.767876,0.346506],"Co":[12.91451,2.481908,3.466894,2.106351,6.960892,-0.936572,4.507138,0.009126,16.438129,76.98732,0.314418],"Ni":[13.521865,6.947285,3.866028,2.1359,4.284731,-2.762697,4.077277,0.286763,14.622634,71.96608,0.004437],"Cu":[14.014192,4.784577,5.056806,1.457971,6.932996,-3.254477,3.73828,0.003744,13.034982,72.554794,0.265666],"Zn":[14.741002,6.907748,4.642337,2.191766,38.424042,-36.915829,3.388232,0.243315,11.903689,63.31213,0.000397],"Ga":[15.758946,6.841123,4.121016,2.714681,2.395246,-0.847395,3.121754,0.226057,12.482196,66.203621,0.007238],"Ge":[16.540613,1.5679,3.727829,3.345098,6.785079,0.018726,2.866618,0.012198,13.432163,58.866047,0.210974],"As":[17.025642,4.503441,3.715904,3.9372,6.790175,-2.984117,2.597739,0.003012,14.272119,50.437996,0.193015],"Se":[17.354071,4.653248,4.259489,4.136455,6.749163,-3.160982,2.349787,0.00255,15.57946,45.181202,0.177432],"Br":[17.55057,5.411882,3.93718,3.880645,6.707793,-2.492088,2.119226,16.557184,0.002481,42.164009,0.162121],"Kr":[17.655279,6.848105,4.171004,3.44676,6.6852,-2.810592,1.908231,16.606236,0.001598,39.917473,0.146896],"Rb":[8.123134,2.138042,6.761702,1.156051,17.679546,1.139548,15.142385,33.542667,0.129372,224.132507,1.713368],"Sr":[17.730219,9.795867,6.099763,2.620025,0.600053,1.140251,1.56306,14.310868,0.120574,135.771317,0.120574],"Y":[17.79204,10.253252,5.714949,3.170516,0.918251,1.131787,1.429691,13.132816,0.112173,108.197029,0.112173],"Zr":[17.859772,10.911038,5.821115,3.512513,0.746965,1.124859,1.310692,12.319285,0.104353,91.777542,0.104353],"Nb":[17.958399,12.063054,5.007015,3.287667,1.531019,1.123452,1.21159,12.246687,0.098615,75.011948,0.098615],"Mo":[6.236218,17.987711,12.973127,3.451426,0.210899,1.10877,0.09078,1.10831,11.46872,66.684151,0.09078],"Tc":[17.840963,3.428236,1.373012,12.947364,6.335469,1.074784,1.005729,41.901382,119.320541,9.781542,0.083391],"Ru":[6.271624,17.906738,14.123269,3.746008,0.908235,1.043992,0.07704,0.928222,9.555345,35.86068,123.552246],"Rh":[6.216648,17.919739,3.854252,0.840326,15.173498,0.995452,0.070789,0.856121,33.889484,121.686691,9.029517],"Pd":[6.121511,4.784063,16.631683,4.318258,13.246773,0.883099,0.062549,0.784031,8.751391,34.489983,0.784031],"Ag":[6.073874,17.155437,4.173344,0.852238,17.988686,0.756603,0.055333,7.896512,28.443739,110.376106,0.716809],"Cd":[6.080986,18.019468,4.018197,1.30351,17.974669,0.603504,0.04899,7.273646,29.119284,95.831207,0.661231],"In":[6.196477,18.816183,4.050479,1.638929,17.962912,0.333097,0.042072,6.695665,31.00979,103.284348,0.610714],"Sn":[19.325171,6.281571,4.498866,1.856934,17.917318,0.119024,6.118104,0.036915,32.529045,95.037186,0.565651],"Sb":[5.394956,6.54957,19.650681,1.82782,17.867832,-0.290506,33.326523,0.030974,5.564929,87.130966,0.523992],"Te":[6.660302,6.940756,19.847015,1.557175,17.802427,-0.806668,33.031654,0.02575,5.065547,84.101616,0.48766],"I":[19.884502,6.736593,8.110516,1.170953,17.548716,-0.448811,4.628591,0.027754,31.849096,84.406387,0.46355],"Xe":[19.97892,11.774945,9.332182,1.244749,17.737501,-6.065902,4.143356,0.010142,28.7962,75.280685,0.413616],"Cs":[17.418674,8.314444,10.323193,1.383834,19.876251,-2.322802,0.399828,0.016872,25.605827,233.339676,3.826915],"Ba":[19.747343,17.368477,10.465718,2.592602,11.003653,-5.183497,3.481823,0.371224,21.226641,173.834274,0.010719],"La":[19.966019,27.329655,11.018425,3.086696,17.335455,-21.745489,3.197408,0.003446,19.955492,141.381973,0.341817],"Ce":[17.355122,43.988499,20.54665,3.13067,11.353665,-38.386017,0.328369,0.002047,3.088196,134.907654,18.83296],"Pr":[21.551311,17.16173,11.903859,2.679103,9.564197,-3.871068,2.995675,0.312491,17.716705,152.192825,0.010468],"Nd":[17.331244,62.783924,12.160097,2.663483,22.23995,-57.189842,0.300269,0.00132,17.026001,148.748993,2.910268],"Pm":[17.286388,51.560162,12.478557,2.675515,22.960947,-45.973682,0.28662,0.00155,16.223755,143.984512,2.79648],"Sm":[23.700363,23.072214,12.777782,2.684217,17.204367,-17.452166,2.689539,0.003491,15.495437,139.862473,0.274536],"Eu":[17.186195,37.156837,13.103387,2.707246,24.419271,-31.586687,0.261678,0.001995,14.78736,134.816299,2.581883],"Gd":[24.898117,17.104952,13.222581,3.266152,48.995213,-43.505684,2.435028,0.246961,13.996325,110.863091,0.001383],"Tb":[25.910013,32.344139,13.765117,2.751404,17.064405,-26.851971,2.373912,0.002034,13.481969,125.83651,0.236916],"Dy":[26.671785,88.687576,14.065445,2.768497,17.067781,-83.279831,2.282593,0.000665,12.92023,121.937187,0.225531],"Ho":[27.15019,16.999819,14.059334,3.386979,46.546471,-41.165253,2.16966,0.215414,12.213148,100.506783,0.001211],"Er":[28.174887,82.493271,14.624002,2.802756,17.018515,-77.135223,2.120995,0.00064,11.915256,114.529938,0.207519],"Tm":[28.925894,76.173798,14.904704,2.814812,16.998117,-70.839813,2.046203,0.000656,11.465375,111.41198,0.199376],"Yb":[29.67676,65.624069,15.160854,2.830288,16.99785,-60.313812,1.97763,0.00072,11.044622,108.139153,0.19211],"Lu":[30.122866,15.099346,56.314899,3.54098,16.943729,-51.049416,1.88309,10.342764,0.00078,89.55925,0.183849],"Hf":[30.617033,15.145351,54.933548,4.096253,16.896156,-49.719837,1.795613,9.934469,0.000739,76.189705,0.175914],"Ta":[31.066359,15.341823,49.278297,4.577665,16.828321,-44.119026,1.708732,9.618455,0.00076,66.346199,0.168002],"W":[31.5079,15.682498,37.960129,4.885509,16.792112,-32.864574,1.629485,9.446448,0.000898,59.980675,0.160798],"Re":[31.888456,16.117104,42.390297,5.211669,16.767591,-37.412682,1.549238,9.233474,0.000689,54.516373,0.152815],"Os":[32.210297,16.67844,48.559906,5.455839,16.735533,-43.677956,1.473531,9.049695,0.000519,50.210201,0.145771],"Ir":[32.004436,1.975454,17.070105,15.939454,5.990003,4.018893,1.353767,81.014175,0.128093,7.661196,26.659403],"Pt":[31.273891,18.44544,17.063745,5.555933,1.57527,4.050394,1.316992,8.797154,0.124741,40.177994,1.316997],"Au":[16.77739,19.317156,32.979683,5.595453,10.576854,-6.279078,0.122737,8.62157,1.256902,38.00882,0.000601],"Hg":[16.83989,20.023823,28.428564,5.881564,4.714706,4.076478,0.115905,8.256927,1.19525,39.247227,1.19525],"Tl":[16.630795,19.386616,32.808571,1.747191,6.356862,4.066939,0.110704,7.181401,1.11973,90.660263,26.014978],"Pb":[16.419567,32.73859,6.530247,2.342742,19.916475,4.049824,0.105499,1.055049,25.02589,80.906593,6.664449],"Bi":[16.282274,32.725136,6.678302,2.69475,20.576559,4.040914,0.10118,1.002287,25.714146,77.057549,6.291882],"Po":[16.289164,32.807171,21.095163,2.505901,7.254589,4.046556,0.098121,0.966265,6.046622,76.598068,28.096128],"At":[16.011461,32.615547,8.113899,2.884082,21.377867,3.995684,0.092639,0.904416,26.543257,68.372963,5.499512],"Rn":[16.070229,32.641106,21.489658,2.299218,9.480184,4.020977,0.090437,0.876409,5.239687,69.188477,27.632641],"Fr":[16.007385,32.66383,21.594351,1.598497,11.121192,4.003472,0.087031,0.840187,4.954467,199.805801,26.905106],"Ra":[32.56369,21.396671,11.298093,2.834688,15.914965,3.981773,0.80198,4.590666,22.758972,160.404388,0.083544],"Ac":[15.914053,32.535042,21.553976,11.433394,3.612409,3.939212,0.080511,0.770669,4.352206,21.381622,130.500748],"Th":[15.784024,32.454899,21.849222,4.239077,11.736191,3.922533,0.077067,0.735137,4.097976,109.464111,20.512138],"Pa":[32.740208,21.973675,12.957398,3.683832,15.744058,3.886066,0.709545,4.050881,19.231543,117.255005,0.07404],"U":[15.679275,32.824306,13.660459,3.687261,22.279434,3.854444,0.071206,0.681177,18.236156,112.500038,3.930325],"Np":[32.999901,22.638077,14.219973,3.67295,15.683245,3.769391,0.657086,3.854918,17.435474,109.464485,0.068033],"Pu":[33.281178,23.148544,15.153755,3.031492,15.704215,3.6642,0.634999,3.856168,16.849735,121.292038,0.064857],"Am":[33.435162,23.657259,15.576339,3.027023,15.7461,3.54116,0.612785,3.792942,16.195778,117.757004,0.061755],"Cm":[15.804837,33.480801,24.150198,3.655563,15.499866,3.39084,0.058619,0.59016,3.67472,100.736191,15.408296],"Bk":[15.889072,33.625286,24.710381,3.707139,15.839268,3.213169,0.055503,0.569571,3.615472,97.694786,14.754303],"Cf":[33.794075,25.467693,16.048487,3.657525,16.008982,3.005326,0.550447,3.581973,14.357388,96.064972,0.05245]};

const XRD_DEMO_CIFS = {
  si_diamond: [
    {
      name: "Si (Fd-3m)",
      xVal: 0,
      cif: `data_Si_diamond
_chemical_name_common 'Silicon (Diamond Cubic Standard)'
_chemical_formula_sum 'Si8'
_cell_length_a 5.4309
_cell_length_b 5.4309
_cell_length_c 5.4309
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 227
_symmetry_space_group_name_H-M 'F d -3 m'
_cell_formula_units_Z 8
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Si1 Si 0.125 0.125 0.125 1.0`
    }
  ],
  mos2_2h: [
    {
      name: "2H-MoS2 (Bulk P63/mmc)",
      xVal: 0,
      cif: `data_2H_MoS2
_chemical_name_common '2H Molybdenum Disulfide'
_chemical_formula_sum 'Mo2 S4'
_cell_length_a 3.1604
_cell_length_b 3.1604
_cell_length_c 12.2950
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number 194
_symmetry_space_group_name_H-M 'P 63/m m c'
_cell_formula_units_Z 2
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Mo1 Mo 0.333333 0.666667 0.250000 1.0
S1 S 0.333333 0.666667 0.621000 1.0`
    }
  ],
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
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Ti1 Ti 0.0000 0.0000 0.0000 1.0
O1 O 0.0000 0.0000 0.2081 1.0`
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
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Ti1 Ti 0.0000 0.0000 0.0000 1.0
O1 O 0.3053 0.3053 0.0000 1.0`
    }
  ],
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
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Ba1 Ba 0.0000 0.0000 0.0000 1.0
Ti1 Ti 0.5000 0.5000 0.5000 1.0
O1 O 0.5000 0.5000 0.0000 1.0`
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
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Ba1 Ba 0.0000 0.0000 0.0000 1.0
Ti1 Ti 0.5000 0.5000 0.5150 1.0
O1 O 0.5000 0.5000 -0.0250 1.0
O2 O 0.5000 0.0000 0.4850 1.0`
    }
  ],
  al2o3_corundum: [
    {
      name: "alpha-Al2O3 Corundum (R-3c)",
      xVal: 0,
      cif: `data_Al2O3_Corundum
_chemical_name_common 'Alpha Alumina Corundum (NIST 676a)'
_chemical_formula_sum 'Al2 O3'
_cell_length_a 4.7589
_cell_length_b 4.7589
_cell_length_c 12.9910
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number 167
_symmetry_space_group_name_H-M 'R -3 c'
_cell_formula_units_Z 6
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
Al1 Al 0.0000 0.0000 0.3522 1.0
O1 O 0.3064 0.0000 0.2500 1.0`
    }
  ]
};

const XRD_SIM_STATE = {
  subView: "powder",
  cases: [],
  activeCaseId: null,
  expData: null, // { name, xs, ys }
  sortCol: "twoTheta",
  sortDir: "asc",
  hoverInfo: null,
  dragBound: false,
  mouseBound: false,
  initialized: false,
  nextId: 1
};
window.XRD_SIM_STATE = XRD_SIM_STATE;

// ============================================================================
// 1. Element, Metric Tensor & Crystallography Core Helpers
// ============================================================================

function _xrdCleanElementSymbol(raw) {
  const s = String(raw || "").trim();
  if (!s) return "C";
  const m = s.match(/^([A-Za-z]{1,2})/);
  if (!m) return "C";
  let sym = m[1][0].toUpperCase() + (m[1][1] ? m[1][1].toLowerCase() : "");
  if (sym === "D" || sym === "T") sym = "H";
  if (XRD_WAAS_KIRF_98[sym]) return sym;
  if (sym.length === 2 && XRD_WAAS_KIRF_98[sym[0]]) return sym[0];
  return "C";
}

function _xrdAtomicFormFactor(sym, sInvA) {
  const c = XRD_WAAS_KIRF_98[sym];
  if (!c) {
    const elMeta = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[sym] : null;
    const z = elMeta ? elMeta.n : 6;
    return z * Math.exp(-2.5 * sInvA * sInvA);
  }
  const s2 = sInvA * sInvA;
  let val = c[5];
  for (let i = 0; i < 5; i++) {
    val += c[i] * Math.exp(-c[6 + i] * s2);
  }
  return Math.max(0, val);
}

function _xrdCellParamsToVectors(a, b, c, alpha, beta, gamma) {
  const deg = Math.PI / 180;
  const al = alpha * deg, be = beta * deg, ga = gamma * deg;
  const ax = a, ay = 0, az = 0;
  const bx = b * Math.cos(ga);
  const by = b * Math.sin(ga);
  const bz = 0;
  const cx = c * Math.cos(be);
  const cy = (Math.abs(Math.sin(ga)) > 1e-8)
    ? c * (Math.cos(al) - Math.cos(be) * Math.cos(ga)) / Math.sin(ga)
    : 0;
  const czSq = Math.max(1e-8, c * c - cx * cx - cy * cy);
  const cz = Math.sqrt(czSq);
  return [[ax, ay, az], [bx, by, bz], [cx, cy, cz]];
}

function _xrdVectorsToCellParams(vecs) {
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const norm = u => Math.sqrt(dot(u, u));
  const v0 = vecs[0], v1 = vecs[1], v2 = vecs[2];
  const a = norm(v0), b = norm(v1), c = norm(v2);
  const rad = 180 / Math.PI;
  const clamp = x => Math.max(-1, Math.min(1, x));
  const alpha = Math.acos(clamp(dot(v1, v2) / (b * c))) * rad;
  const beta  = Math.acos(clamp(dot(v0, v2) / (a * c))) * rad;
  const gamma = Math.acos(clamp(dot(v0, v1) / (a * b))) * rad;
  return { a, b, c, alpha, beta, gamma };
}

function _xrdInferCrystalSystem(a, b, c, alpha, beta, gamma) {
  const eq = (x, y) => Math.abs(x - y) < 0.015;
  const eqA = (x, y) => Math.abs(x - y) < 0.35;
  const all90 = eqA(alpha, 90) && eqA(beta, 90) && eqA(gamma, 90);
  if (all90 && eq(a, b) && eq(b, c)) return "Cubic";
  if (all90 && eq(a, b)) return "Tetragonal";
  if (all90) return "Orthorhombic";
  if (eq(a, b) && eqA(alpha, 90) && eqA(beta, 90) && eqA(gamma, 120)) return "Hexagonal";
  if (eq(a, b) && eq(b, c) && eqA(alpha, beta) && eqA(beta, gamma)) return "Trigonal";
  if ((eqA(alpha, 90) && eqA(gamma, 90)) || (eqA(alpha, 90) && eqA(beta, 90))) return "Monoclinic";
  return "Triclinic";
}

function _xrdReciprocalBasis(vectors) {
  const [a1, a2, a3] = vectors;
  const cross = (u, v) => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0]
  ];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const a2xa3 = cross(a2, a3);
  const vSigned = dot(a1, a2xa3);
  const volume = Math.abs(vSigned);
  if (volume < 1e-6) return null;
  const invV = 1 / vSigned;
  const b1 = a2xa3.map(x => x * invV);
  const b2 = cross(a3, a1).map(x => x * invV);
  const b3 = cross(a1, a2).map(x => x * invV);
  return { b1, b2, b3, volume };
}

function _xrdExtractSweepX(filename) {
  const base = String(filename || "").replace(/^.*[\\/]/, "").replace(/\.[^/.]+$/, "");
  const m = base.match(/([+-]?\d+(?:\.\d+)?)\s*(?:v_a|vpa|gpa|k|c|nm|pct|a|ang)?$/i)
    || base.match(/(?:e|efield|ef|p|strain|eps|temp|t|step|frame)[_\-=]?([+-]?\d+(?:\.\d+)?)/i)
    || base.match(/([+-]?\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : NaN;
}

function _xrdFormatFormula(atoms) {
  if (!atoms || !atoms.length) return "Crystal";
  const counts = new Map();
  atoms.forEach(a => {
    const el = _xrdCleanElementSymbol(a.element);
    counts.set(el, (counts.get(el) || 0) + (Number.isFinite(a.occ) ? a.occ : 1));
  });
  const gcd = (x, y) => y < 1e-6 ? x : gcd(y, x % y);
  const ints = [];
  counts.forEach(v => { if (Math.abs(v - Math.round(v)) < 0.02) ints.push(Math.max(1, Math.round(v))); });
  let div = 1;
  if (ints.length === counts.size && ints.length > 0) {
    div = ints.reduce((g, v) => gcd(g, v), ints[0]);
  }
  const anionOrder = { Si: 1, B: 2, C: 3, Ge: 4, As: 5, Sb: 6, P: 7, N: 8, H: 9, Te: 10, Se: 11, S: 12, I: 13, Br: 14, Cl: 15, O: 16, F: 17 };
  const hasC = counts.has("C"), hasH = counts.has("H");
  const syms = Array.from(counts.keys()).sort((a, b) => {
    if (hasC && hasH) {
      if (a === "C") return -1;
      if (b === "C") return 1;
      if (a === "H") return -1;
      if (b === "H") return 1;
    }
    const ra = anionOrder[a] || 0, rb = anionOrder[b] || 0;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
  return syms.map(s => {
    const n = counts.get(s) / (div || 1);
    const rounded = Math.abs(n - Math.round(n)) < 0.02 ? Math.round(n) : Number(n.toFixed(2));
    return rounded === 1 ? s : `${s}${rounded}`;
  }).join("");
}

function _xrdComputeDensityGcm3(atoms, volA3) {
  if (!atoms || !atoms.length || !(volA3 > 0)) return 0;
  let massAmu = 0;
  atoms.forEach(a => {
    const sym = _xrdCleanElementSymbol(a.element);
    const meta = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[sym] : null;
    const m = meta && Number.isFinite(meta.m) ? meta.m : 12.011;
    const occ = Number.isFinite(a.occ) ? a.occ : 1;
    massAmu += m * occ;
  });
  // 1 amu / A^3 = 1.6605390666 g/cm^3
  return (massAmu * 1.6605390666) / volA3;
}

function _xrdNormalizeCrystalObject(raw, fallbackName = "Crystal", rawText = "") {
  if (!raw || !Array.isArray(raw.atoms) || !raw.atoms.length) return null;
  let vecs = Array.isArray(raw.vectors) && raw.vectors.length === 3 ? raw.vectors : null;
  let a = Number(raw.a), b = Number(raw.b), c = Number(raw.c);
  let alpha = Number(raw.alpha) || 90, beta = Number(raw.beta) || 90, gamma = Number(raw.gamma) || 90;
  if (!vecs && a > 0 && b > 0 && c > 0) {
    vecs = _xrdCellParamsToVectors(a, b, c, alpha, beta, gamma);
  }
  if (!vecs) return null;
  const lat = _xrdVectorsToCellParams(vecs);
  const recip = _xrdReciprocalBasis(vecs);
  if (!recip) return null;

  // Compute inverse matrix of [a1; a2; a3] columns (= transpose of [b1; b2; b3]) for Cart->Frac if needed
  const mod1 = v => {
    let r = v - Math.floor(v);
    if (r >= 0.9999995) r = 0;
    return r;
  };
  const normAtoms = raw.atoms.map(at => {
    const sym = _xrdCleanElementSymbol(at.element || at.symbol || at.type_symbol || at.label);
    let fx = Number(at.x), fy = Number(at.y), fz = Number(at.z);
    if (!Number.isFinite(fx) && Number.isFinite(at.cx)) {
      const rx = Number(at.cx) || 0, ry = Number(at.cy) || 0, rz = Number(at.cz) || 0;
      fx = rx * recip.b1[0] + ry * recip.b1[1] + rz * recip.b1[2];
      fy = rx * recip.b2[0] + ry * recip.b2[1] + rz * recip.b2[2];
      fz = rx * recip.b3[0] + ry * recip.b3[1] + rz * recip.b3[2];
    }
    if (!Number.isFinite(fx)) fx = 0;
    if (!Number.isFinite(fy)) fy = 0;
    if (!Number.isFinite(fz)) fz = 0;
    const occRaw = at.occupancy !== undefined ? Number(at.occupancy) : (at.occ !== undefined ? Number(at.occ) : 1.0);
    const occ = Number.isFinite(occRaw) ? Math.max(0, Math.min(1, occRaw)) : 1.0;
    const uisoRaw = Number(at.uiso);
    const bSite = Number.isFinite(uisoRaw) && uisoRaw > 0 && uisoRaw < 1.5 ? 8 * Math.PI * Math.PI * uisoRaw : null;
    return { element: sym, x: mod1(fx), y: mod1(fy), z: mod1(fz), occ, bSite };
  }).filter(at => at.occ > 0);

  if (!normAtoms.length) return null;

  const crystalSystem = raw.crystal_system || raw.crystalSystem ||
    _xrdInferCrystalSystem(lat.a, lat.b, lat.c, lat.alpha, lat.beta, lat.gamma);
  const spaceGroup = raw.space_group || raw.spaceGroup || "P 1 (1)";
  const formula = _xrdFormatFormula(normAtoms);
  const zUnits = Number(raw.formula_units_Z || raw.formulaUnitsZ) || 1;
  const density = _xrdComputeDensityGcm3(normAtoms, recip.volume);

  return {
    name: raw.name || fallbackName || formula,
    formula,
    crystalSystem,
    spaceGroup,
    formulaUnitsZ: zUnits,
    a: lat.a, b: lat.b, c: lat.c,
    alpha: lat.alpha, beta: lat.beta, gamma: lat.gamma,
    volume: recip.volume,
    density,
    vectors: vecs,
    recip,
    atoms: normAtoms,
    rawText
  };
}

function parseXrdStructureText(text, filename) {
  const low = String(filename || "").toLowerCase();
  if (low.endsWith(".cif") && typeof parseCifFullCrystal === "function") {
    try {
      const c = parseCifFullCrystal(text, filename);
      const norm = _xrdNormalizeCrystalObject(c, filename, text);
      if (norm) return norm;
    } catch (_) {}
  }
  if (typeof parsePostDataStructureFile === "function") {
    try {
      const p = parsePostDataStructureFile(text, filename);
      const norm = _xrdNormalizeCrystalObject(p, filename, text);
      if (norm) return norm;
    } catch (_) {}
  }
  return null;
}

// ============================================================================
// 2. Kinematical XRD Diffraction Engine (Bragg, F_hkl, LP, March-Dollase)
// ============================================================================

function getXrdSimulationParams() {
  const anodeKey = document.getElementById("xrd-anode")?.value || "Cu_Ka1";
  const preset = XRD_ANODE_PRESETS[anodeKey] || XRD_ANODE_PRESETS.Cu_Ka1;
  const lambdaInput = parseFloat(document.getElementById("xrd-lambda")?.value);
  const lambda1 = (anodeKey === "custom" && Number.isFinite(lambdaInput) && lambdaInput > 0.05)
    ? lambdaInput : preset.ka1;
  const twoThetaMin = Math.max(0.5, Math.min(165, parseFloat(document.getElementById("xrd-2t-min")?.value) || 5));
  const twoThetaMax = Math.max(twoThetaMin + 5, Math.min(175, parseFloat(document.getElementById("xrd-2t-max")?.value) || 90));
  const step = Math.max(0.002, Math.min(0.25, parseFloat(document.getElementById("xrd-step")?.value) || 0.02));
  const zeroShift = Math.max(-5, Math.min(5, parseFloat(document.getElementById("xrd-zero-shift")?.value) || 0));
  const lpMode = document.getElementById("xrd-lp-mode")?.value || "bragg_brentano";
  const profileShape = document.getElementById("xrd-profile-shape")?.value || "pvoigt";
  const eta = Math.max(0, Math.min(1, parseFloat(document.getElementById("xrd-eta")?.value) ?? 0.5));
  const fwhmInst = Math.max(0.01, Math.min(4.0, parseFloat(document.getElementById("xrd-fwhm")?.value) || 0.18));
  const sizeNm = Math.max(0, Math.min(2000, parseFloat(document.getElementById("xrd-size-nm")?.value) || 0));
  const strainPct = Math.max(0, Math.min(5.0, parseFloat(document.getElementById("xrd-strain-pct")?.value) || 0));
  const bIso = Math.max(0, Math.min(15, parseFloat(document.getElementById("xrd-biso")?.value) ?? 0.5));
  const uvwU = parseFloat(document.getElementById("xrd-uvw-u")?.value) || 0.012;
  const uvwV = parseFloat(document.getElementById("xrd-uvw-v")?.value) || -0.015;
  const uvwW = parseFloat(document.getElementById("xrd-uvw-w")?.value) || 0.032;
  const marchR = Math.max(0.1, Math.min(4.0, parseFloat(document.getElementById("xrd-march-r")?.value) || 1.0));
  const prefStr = document.getElementById("xrd-pref-hkl")?.value || "0,0,1";
  const prefNums = prefStr.split(/[\s,;]+/).map(Number).filter(Number.isFinite);
  const prefHkl = prefNums.length === 3 && (prefNums[0] || prefNums[1] || prefNums[2]) ? prefNums : [0, 0, 1];
  const mergeSym = document.getElementById("xrd-merge-sym")?.checked !== false;

  return {
    anodeKey,
    anodeLabel: anodeKey === "custom" ? `Custom (${lambda1.toFixed(4)} Å)` : preset.label,
    lambda1,
    lambda2: preset.ka2,
    ka2Ratio: preset.ratio || 0,
    twoThetaMin, twoThetaMax, step, zeroShift,
    lpMode, profileShape, eta, fwhmInst,
    sizeNm, strainPct, bIso,
    u: uvwU, v: uvwV, w: uvwW,
    marchR, prefHkl, mergeSym
  };
}

function _xrdCalcLP(twoThetaDeg, lambda, lpMode) {
  if (lpMode === "none") return 1.0;
  const tRad = (twoThetaDeg * Math.PI) / 360;
  const sinT = Math.sin(tRad);
  const cosT = Math.cos(tRad);
  const sin2 = sinT * sinT;
  if (sin2 * cosT < 1e-6) return 1.0;
  const cos2t = Math.cos(2 * tRad);
  const cos2tSq = cos2t * cos2t;
  let pol = (1 + cos2tSq) * 0.5;
  if (lpMode === "mono_graphite") {
    // Graphite (002) d = 3.354 A
    const sinTm = Math.min(0.95, lambda / 6.708);
    const cos2tmSq = Math.pow(1 - 2 * sinTm * sinTm, 2);
    pol = (1 + cos2tmSq * cos2tSq) / (1 + cos2tmSq);
  } else if (lpMode === "synchrotron") {
    const P = 0.95;
    pol = P + (1 - P) * cos2tSq;
  }
  return pol / (sin2 * cosT);
}

function _xrdPeakFwhm(twoThetaDeg, params, lambdaUse) {
  const tRad = (twoThetaDeg * Math.PI) / 360;
  const cosT = Math.max(0.05, Math.cos(tRad));
  const tanT = Math.tan(tRad);
  let hInst = params.fwhmInst;
  if (params.profileShape === "caglioti") {
    hInst = Math.sqrt(Math.max(1e-4, params.u * tanT * tanT + params.v * tanT + params.w));
  }
  let hSize = 0;
  if (params.sizeNm > 0) {
    hSize = (180 / Math.PI) * (0.9 * lambdaUse) / (10 * params.sizeNm * cosT);
  }
  const hInstSize = Math.sqrt(hInst * hInst + hSize * hSize);
  const hStrain = params.strainPct > 0 ? (180 / Math.PI) * 4 * (params.strainPct / 100) * tanT : 0;
  return Math.max(0.015, hInstSize + hStrain);
}

function _xrdCanonicalRepScore(h, k, l) {
  const nPos = (h >= 0 ? 1 : 0) + (k >= 0 ? 1 : 0) + (l >= 0 ? 1 : 0);
  const nNonZeroPos = (h > 0 ? 1 : 0) + (k > 0 ? 1 : 0) + (l > 0 ? 1 : 0);
  const ah = Math.abs(h), ak = Math.abs(k), al = Math.abs(l);
  const descOrder = (ah >= ak ? 5000 : 0) + (ak >= al ? 2500 : 0) + (h >= k ? 500 : 0) + (k >= l ? 250 : 0);
  return nPos * 1e6 + nNonZeroPos * 1e5 + descOrder + ah * 40 + ak * 10 + h * 4 + k * 2 + l;
}

function simulateXrdForCrystal(crystal, params) {
  if (!crystal || !crystal.recip || !crystal.atoms.length) return null;
  const { b1, b2, b3 } = crystal.recip;
  const minT = Math.max(0.5, params.twoThetaMin - 3.0);
  const maxT = Math.min(176, params.twoThetaMax + 3.0);
  const sMax = Math.sin((maxT * Math.PI) / 360) / params.lambda1;
  const sMin = Math.sin((minT * Math.PI) / 360) / params.lambda1;
  const invDmax = 2 * sMax; // 1 / d_min
  const invDmin = 2 * sMin;
  const dMin = 1 / Math.max(1e-6, invDmax);

  // Mathematically exact Cauchy-Schwarz Miller bounds: |h| <= |a1| / d_min
  let hMax = Math.min(35, Math.ceil(crystal.a * invDmax) + 1);
  let kMax = Math.min(35, Math.ceil(crystal.b * invDmax) + 1);
  let lMax = Math.min(35, Math.ceil(crystal.c * invDmax) + 1);
  while ((2 * hMax + 1) * (2 * kMax + 1) * (2 * lMax + 1) > 220000) {
    if (hMax >= kMax && hMax >= lMax && hMax > 6) hMax--;
    else if (kMax >= lMax && kMax > 6) kMax--;
    else if (lMax > 6) lMax--;
    else break;
  }

  // Group atoms by element species + per-site B factor for fast structure factor inner loop
  const speciesGroups = new Map();
  let sumZ = 0;
  crystal.atoms.forEach(at => {
    const zEst = _xrdAtomicFormFactor(at.element, 0);
    sumZ += zEst * at.occ;
    const bUse = at.bSite !== null ? at.bSite : params.bIso;
    const key = `${at.element}|${bUse.toFixed(4)}`;
    if (!speciesGroups.has(key)) speciesGroups.set(key, { el: at.element, b: bUse, sites: [] });
    speciesGroups.get(key).sites.push(at);
  });
  const speciesArr = Array.from(speciesGroups.values());
  const absThresh = Math.max(1e-3, sumZ * 1e-4);

  // Preferred orientation unit reciprocal vector
  const pH = params.prefHkl[0], pK = params.prefHkl[1], pL = params.prefHkl[2];
  const pVec = [
    pH * b1[0] + pK * b2[0] + pL * b3[0],
    pH * b1[1] + pK * b2[1] + pL * b3[1],
    pH * b1[2] + pK * b2[2] + pL * b3[2]
  ];
  const pNorm = Math.sqrt(pVec[0] * pVec[0] + pVec[1] * pVec[1] + pVec[2] * pVec[2]) || 1;
  const applyTexture = Math.abs(params.marchR - 1.0) > 1e-4;
  const rTex = params.marchR;

  const twoPi = 2 * Math.PI;
  const radToDeg = 180 / Math.PI;
  const rawVectors = []; // Store Friedel half-space hits for optional SAED & family grouping
  const families = new Map();

  for (let h = 0; h <= hMax; h++) {
    for (let k = -kMax; k <= kMax; k++) {
      if (h === 0 && k < 0) continue;
      for (let l = -lMax; l <= lMax; l++) {
        if (h === 0 && k === 0 && l <= 0) continue;

        const gx = h * b1[0] + k * b2[0] + l * b3[0];
        const gy = h * b1[1] + k * b2[1] + l * b3[1];
        const gz = h * b1[2] + k * b2[2] + l * b3[2];
        const invDSq = gx * gx + gy * gy + gz * gz;
        if (invDSq < invDmin * invDmin * 0.9 || invDSq > invDmax * invDmax * 1.01) continue;

        const invD = Math.sqrt(invDSq);
        const d = 1 / invD;
        const s = 0.5 * invD;
        const s2 = s * s;
        const sinTheta = params.lambda1 * s;
        if (sinTheta <= 0 || sinTheta >= 0.9999) continue;

        let re = 0, im = 0;
        for (let g = 0; g < speciesArr.length; g++) {
          const grp = speciesArr[g];
          const w = _xrdAtomicFormFactor(grp.el, s) * Math.exp(-grp.b * s2);
          let gRe = 0, gIm = 0;
          const sites = grp.sites;
          for (let j = 0; j < sites.length; j++) {
            const st = sites[j];
            const ang = twoPi * (h * st.x + k * st.y + l * st.z);
            gRe += st.occ * Math.cos(ang);
            gIm += st.occ * Math.sin(ang);
          }
          re += w * gRe;
          im += w * gIm;
        }
        const absF = Math.sqrt(re * re + im * im);
        const fSq = absF * absF;
        const isExtinct = absF < absThresh;
        const phaseDeg = isExtinct ? 0 : Math.atan2(im, re) * radToDeg;

        let texP = 1.0;
        if (applyTexture && !isExtinct) {
          const cosA = Math.min(1, Math.abs(gx * pVec[0] + gy * pVec[1] + gz * pVec[2]) / (invD * pNorm));
          const sin2A = Math.max(0, 1 - cosA * cosA);
          texP = Math.pow(rTex * rTex * cosA * cosA + sin2A / rTex, -1.5);
        }

        const twoTheta1 = 2 * Math.asin(sinTheta) * radToDeg + params.zeroShift;
        const twoTheta2 = (params.lambda2 && params.lambda2 * s < 0.9999)
          ? (2 * Math.asin(params.lambda2 * s) * radToDeg + params.zeroShift) : null;

        // Collect all HKL within compact range for SAED reciprocal plots
        if (Math.abs(h) <= 10 && Math.abs(k) <= 10 && Math.abs(l) <= 10) {
          rawVectors.push({ h, k, l, gx, gy, gz, d, s, absF, fSq, isExtinct, twoTheta1 });
        }

        const famKey = params.mergeSym
          ? `${Math.round(d * 1e5)}|${Math.round(absF * 200)}|${isExtinct ? 0 : 1}`
          : `${h}|${k}|${l}`;

        let fam = families.get(famKey);
        if (!fam) {
          fam = {
            h, k, l,
            hkl: `(${h} ${k} ${l})`,
            bestScore: _xrdCanonicalRepScore(h, k, l),
            d, q: twoPi * invD, s,
            twoTheta: twoTheta1,
            twoTheta2,
            mult: 0,
            texSum: 0,
            absF, fSq, phaseDeg,
            isExtinct
          };
          families.set(famKey, fam);
        } else {
          const sc = _xrdCanonicalRepScore(h, k, l);
          if (sc > fam.bestScore) {
            fam.bestScore = sc;
            fam.h = h; fam.k = k; fam.l = l;
            fam.hkl = `(${h} ${k} ${l})`;
          }
        }
        fam.mult += 2; // Friedel pair (+h,+k,+l) and (-h,-k,-l)
        fam.texSum += 2 * texP;
      }
    }
  }

  // Filter families to requested scan window and compute LP + intensities
  const allRefs = [];
  let maxInt = 0;
  let allowedCount = 0;
  let extinctCount = 0;

  families.forEach(fam => {
    if (fam.twoTheta < params.twoThetaMin - 0.5 || fam.twoTheta > params.twoThetaMax + 0.5) return;
    const lp = _xrdCalcLP(fam.twoTheta, params.lambda1, params.lpMode);
    const lpEff = lp;
    const texMean = fam.mult > 0 ? fam.texSum / fam.mult : 1.0;
    const intRaw = fam.isExtinct ? 0 : fam.fSq * fam.texSum * lpEff;
    if (fam.isExtinct) extinctCount++;
    else {
      allowedCount++;
      if (intRaw > maxInt) maxInt = intRaw;
    }
    allRefs.push({
      h: fam.h, k: fam.k, l: fam.l,
      hkl: fam.hkl,
      d: fam.d,
      q: fam.q,
      s: fam.s,
      twoTheta: fam.twoTheta,
      twoTheta2: fam.twoTheta2,
      mult: fam.mult,
      absF: fam.absF,
      phaseDeg: fam.phaseDeg,
      lp: lpEff,
      texFactor: texMean,
      intRaw,
      irel: 0,
      isExtinct: fam.isExtinct
    });
  });

  if (maxInt <= 0) maxInt = 1;
  allRefs.forEach(r => {
    r.irel = r.isExtinct ? 0 : (r.intRaw / maxInt) * 100.0;
  });
  allRefs.sort((a, b) => a.twoTheta - b.twoTheta);

  // Evaluate continuous 1D diffraction profile on uniform 2theta grid
  const nPts = Math.min(25000, Math.floor((params.twoThetaMax - params.twoThetaMin) / params.step) + 1);
  const xs2t = new Float64Array(nPts);
  const ysRaw = new Float64Array(nPts);
  for (let i = 0; i < nPts; i++) xs2t[i] = params.twoThetaMin + i * params.step;

  const isGauss = params.profileShape === "gaussian";
  const isLor = params.profileShape === "lorentzian";
  const etaVal = isGauss ? 0 : (isLor ? 1 : params.eta);
  const invStep = 1 / params.step;
  const fourLn2 = 4 * Math.LN2;
  const gNormCoeff = 2 * Math.sqrt(Math.LN2 / Math.PI);
  const lNormCoeff = 2 / Math.PI;

  const addPeakToGrid = (center2t, areaWeight, fwhm) => {
    if (!(areaWeight > 0) || !(fwhm > 0)) return;
    const halfWin = fwhm * (etaVal > 0.05 ? 14 : 5);
    const i0 = Math.max(0, Math.floor((center2t - halfWin - params.twoThetaMin) * invStep));
    const i1 = Math.min(nPts - 1, Math.ceil((center2t + halfWin - params.twoThetaMin) * invStep));
    const gPre = (1 - etaVal) * gNormCoeff / fwhm;
    const lPre = etaVal * lNormCoeff / fwhm;
    const invH2 = 1 / (fwhm * fwhm);
    for (let i = i0; i <= i1; i++) {
      const dx = xs2t[i] - center2t;
      const u2 = 4 * dx * dx * invH2;
      let val = 0;
      if (etaVal < 0.999) val += gPre * Math.exp(-Math.LN2 * u2);
      if (etaVal > 0.001) val += lPre / (1 + u2);
      ysRaw[i] += areaWeight * val;
    }
  };

  allRefs.forEach(r => {
    if (r.isExtinct || r.intRaw <= 0) return;
    const wMain = r.intRaw;
    const fwhm1 = _xrdPeakFwhm(r.twoTheta, params, params.lambda1);
    if (params.lambda2 && params.ka2Ratio > 0 && r.twoTheta2 !== null) {
      const f1 = 1 / (1 + params.ka2Ratio);
      const f2 = params.ka2Ratio / (1 + params.ka2Ratio);
      addPeakToGrid(r.twoTheta, wMain * f1, fwhm1);
      addPeakToGrid(r.twoTheta2, wMain * f2, _xrdPeakFwhm(r.twoTheta2, params, params.lambda2));
    } else {
      addPeakToGrid(r.twoTheta, wMain, fwhm1);
    }
  });

  let yPeakMax = 0;
  for (let i = 0; i < nPts; i++) if (ysRaw[i] > yPeakMax) yPeakMax = ysRaw[i];
  const ysNorm = new Float64Array(nPts);
  const scaleOut = yPeakMax > 0 ? 100.0 / yPeakMax : 1;
  for (let i = 0; i < nPts; i++) ysNorm[i] = ysRaw[i] * scaleOut;

  // Identify dominant peak after normalization
  const allowedRefs = allRefs.filter(r => !r.isExtinct);
  let topPeak = null;
  allowedRefs.forEach(r => { if (!topPeak || r.irel > topPeak.irel) topPeak = r; });

  return {
    crystal,
    params,
    allRefs,
    allowedRefs,
    extinctCount,
    allowedCount,
    topPeak,
    rawVectors,
    xs2t,
    ysNorm,
    dMin
  };
}

// ============================================================================
// 3. Multi-Format Loaders, Demos, Experimental Overlay & Case Manager
// ============================================================================

async function handleXrdFilesUpload(event, append = true, isFolder = false) {
  const rawFiles = Array.from(event?.target?.files || []);
  if (event?.target) event.target.value = "";
  const supportedRe = /\.(cif|cell|xsd|castep|msi|car|vasp|xyz|extxyz)$/i;
  const vaspNameRe = /^(poscar|contcar)($|[._\-])/i;
  let files = rawFiles.filter(f => {
    const n = f.name || "";
    return supportedRe.test(n) || vaspNameRe.test(n);
  });
  if (!files.length) {
    if (typeof showToast === "function") showToast("No supported structure files (*.cif, *.cell, *.xsd, *.castep, *.msi, *.car, POSCAR, *.xyz) found.", "warning");
    return;
  }

  // If folder uploaded, deduplicate auxiliary CASTEP outputs and same-stem multi-format copies cleanly
  if (isFolder) {
    const main = files.filter(f => !/_(bandstr|dos|optics|efield|phonon)\.(cell|castep)$/i.test(f.name));
    if (main.length) files = main;
    const prio = (name) => {
      const low = name.toLowerCase();
      if (low.endsWith(".cif")) return 1;
      if (low.endsWith(".xsd")) return 2;
      if (low.endsWith(".castep")) return 3;
      if (low.endsWith(".cell")) return 4;
      if (low.endsWith(".msi")) return 5;
      if (low.endsWith(".car")) return 6;
      if (low.endsWith(".vasp") || vaspNameRe.test(low)) return 7;
      return 8;
    };
    const byStem = new Map();
    files.forEach(f => {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      const stemKey = rel.replace(/\.[^/.]+$/, "").toLowerCase();
      const prev = byStem.get(stemKey);
      if (!prev || prio(f.name) < prio(prev.name)) byStem.set(stemKey, f);
    });
    files = Array.from(byStem.values());
  }

  if (!append || XRD_SIM_STATE.cases.every(c => c.isDemo)) {
    XRD_SIM_STATE.cases = [];
  }

  let added = 0;
  for (const f of files) {
    const text = await f.text();
    const crystal = parseXrdStructureText(text, f.name);
    if (!crystal) continue;
    const dispName = f.webkitRelativePath ? f.webkitRelativePath.replace(/^[^/]+\//, "") : f.name;
    const xVal = _xrdExtractSweepX(f.name);
    const id = `xrd_${XRD_SIM_STATE.nextId++}`;
    XRD_SIM_STATE.cases.push({
      id,
      name: dispName,
      xVal: Number.isFinite(xVal) ? xVal : XRD_SIM_STATE.cases.length,
      checked: true,
      isDemo: false,
      crystal,
      sim: null
    });
    XRD_SIM_STATE.activeCaseId = id;
    added++;
  }

  if (!added) {
    if (typeof showToast === "function") showToast("Could not parse atomic structure from selected file(s).", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.length > 1 && XRD_SIM_STATE.cases.every(c => Number.isFinite(c.xVal))) {
    XRD_SIM_STATE.cases.sort((a, b) => a.xVal - b.xVal);
  }
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`📡 Loaded ${added} crystal structure${added > 1 ? "s" : ""} for XRD analysis.`, "success");
}
window.handleXrdFilesUpload = handleXrdFilesUpload;

function importXrdFromLibrarySelect() {
  populateXrdLibrarySelect();
  const sel = document.getElementById("xrd-library-select");
  const idx = sel && sel.value !== "" ? Number(sel.value) : 0;
  const list = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  if (!list.length) {
    if (typeof showToast === "function") showToast("No crystal structures are currently loaded in the Library.", "warning");
    return;
  }
  const s = list[idx] || list[0];
  let crystal = null;
  if (s.cif_content || s.raw_cif) {
    crystal = parseXrdStructureText(s.cif_content || s.raw_cif, (s.name || "Library") + ".cif");
  }
  if (!crystal && (s.poscar_text || s.poscar_content)) {
    crystal = parseXrdStructureText(s.poscar_text || s.poscar_content, (s.name || "POSCAR") + ".vasp");
  }
  if (!crystal && Array.isArray(s.atoms) && s.atoms.length) {
    crystal = _xrdNormalizeCrystalObject(s, s.name || s.chemical_formula || "Library Crystal", "");
  }
  if (!crystal) {
    if (typeof showToast === "function") showToast("Selected library entry lacks valid coordinates.", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.every(c => c.isDemo)) XRD_SIM_STATE.cases = [];
  const id = `xrd_${XRD_SIM_STATE.nextId++}`;
  XRD_SIM_STATE.cases.push({
    id,
    name: `${s.structural_id ? s.structural_id + " · " : ""}${s.name || crystal.formula}`,
    xVal: XRD_SIM_STATE.cases.length,
    checked: true,
    isDemo: false,
    crystal,
    sim: null
  });
  XRD_SIM_STATE.activeCaseId = id;
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`💎 Imported "${crystal.formula}" into XRD Simulator.`, "success");
}
window.importXrdFromLibrarySelect = importXrdFromLibrarySelect;

function importXrdFromCifText(name, cifText) {
  if (!cifText) return;
  if (typeof initXrdSimulatorTab === "function") initXrdSimulatorTab();
  const crystal = parseXrdStructureText(cifText, `${name || "Prototype"}.cif`);
  if (!crystal) {
    if (typeof showToast === "function") showToast("Could not parse prototype CIF for XRD simulation.", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.every(c => c.isDemo)) XRD_SIM_STATE.cases = [];
  const id = `xrd_${XRD_SIM_STATE.nextId++}`;
  XRD_SIM_STATE.cases.push({
    id,
    name: `${name || crystal.formula}`,
    xVal: XRD_SIM_STATE.cases.length,
    checked: true,
    isDemo: false,
    crystal,
    sim: null
  });
  XRD_SIM_STATE.activeCaseId = id;
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`📡 Simulating XRD for "${crystal.formula}" (${crystal.spaceGroup}).`, "success");
}
window.importXrdFromCifText = importXrdFromCifText;

function importXrdFromCastAn() {
  const studio = window.CASTEP_STUDIO_STATE;
  let crystal = null;
  if (studio && Array.isArray(studio.jobs)) {
    const job = studio.jobs.find(j => j.id === studio.activeJobId) || studio.jobs[0];
    if (job) {
      if (job.castep_text) crystal = parseXrdStructureText(job.castep_text, job.castep_file || `${job.seed || "CastAn"}.castep`);
      if (!crystal && job.xsd_text) crystal = parseXrdStructureText(job.xsd_text, job.xsd_file || `${job.seed || "CastAn"}.xsd`);
      if (!crystal && job.cell_text) crystal = parseXrdStructureText(job.cell_text, job.cell_file || `${job.seed || "CastAn"}.cell`);
    }
  }
  if (!crystal && studio?.structure) {
    crystal = _xrdNormalizeCrystalObject(studio.structure, studio.structure.name || "CastAn Structure", "");
  }
  if (!crystal && window.CURRENT_VIEW_CIF) {
    const cv = window.CURRENT_VIEW_CIF;
    crystal = (cv.cif_content || cv.raw_cif)
      ? parseXrdStructureText(cv.cif_content || cv.raw_cif, (cv.name || "Viewer") + ".cif")
      : _xrdNormalizeCrystalObject(cv, cv.name || "Viewer Crystal", "");
  }
  if (!crystal) {
    if (typeof showToast === "function") showToast("No crystal structure found in CastAn (load a job or open a crystal first).", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.every(c => c.isDemo)) XRD_SIM_STATE.cases = [];
  const id = `xrd_${XRD_SIM_STATE.nextId++}`;
  XRD_SIM_STATE.cases.push({
    id,
    name: `CastAn · ${crystal.name}`,
    xVal: XRD_SIM_STATE.cases.length,
    checked: true,
    isDemo: false,
    crystal,
    sim: null
  });
  XRD_SIM_STATE.activeCaseId = id;
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`🔬 Imported "${crystal.formula}" from CastAn.`, "success");
}
window.importXrdFromCastAn = importXrdFromCastAn;

function populateXrdLibrarySelect() {
  const sel = document.getElementById("xrd-library-select");
  if (!sel) return;
  const list = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  const prev = sel.value;
  if (!list.length) {
    sel.innerHTML = '<option value="">(No structures in Library yet)</option>';
    return;
  }
  sel.innerHTML = list.map((s, idx) => {
    const lbl = `${s.structural_id || ""} ${s.name || s.chemical_formula || "Crystal"} (${s.space_group || s.crystal_system || ""})`.trim();
    return `<option value="${idx}">${escapeHtml(lbl)}</option>`;
  }).join("");
  if (prev !== "" && list[Number(prev)]) sel.value = prev;
}

function loadXrdDemoPreset(keyOverride = null) {
  const sel = document.getElementById("xrd-demo-select");
  const key = keyOverride || (sel ? sel.value : "si_diamond");
  if (sel && keyOverride) sel.value = keyOverride;
  const items = XRD_DEMO_CIFS[key] || XRD_DEMO_CIFS.si_diamond;
  XRD_SIM_STATE.cases = [];
  items.forEach((it, i) => {
    const crystal = parseXrdStructureText(it.cif, it.name + ".cif");
    if (!crystal) return;
    const id = `xrd_${XRD_SIM_STATE.nextId++}`;
    XRD_SIM_STATE.cases.push({
      id,
      name: it.name,
      xVal: Number.isFinite(it.xVal) ? it.xVal : i,
      checked: true,
      isDemo: true,
      crystal,
      sim: null
    });
    if (i === 0) XRD_SIM_STATE.activeCaseId = id;
  });

  // For layered 2H-MoS2 demo showcase isotropic by default unless user tweaks r
  const rInp = document.getElementById("xrd-march-r");
  if (rInp && !keyOverride && key === "mos2_2h" && Number(rInp.value) === 1.0) {
    rInp.value = "0.55"; // Platy basal (001) enhancement typical of 2H-MoS2 powder/film
  } else if (rInp && key === "si_diamond") {
    rInp.value = "1.00";
  }

  // If multi-phase demo loaded via user click, keep powder or switch to overlay cleanly
  if (items.length > 1 && XRD_SIM_STATE.subView === "powder" && !keyOverride) {
    switchXrdSubView("overlay");
    return;
  }
  recomputeAndRenderXrd();
}
window.loadXrdDemoPreset = loadXrdDemoPreset;

async function handleXrdExperimentalUpload(event) {
  const f = event?.target?.files?.[0];
  if (event?.target) event.target.value = "";
  if (!f) return;
  const text = await f.text();
  const xs = [], ys = [];
  let yMax = -Infinity, yMin = Infinity;
  text.split(/\r?\n/).forEach(ln => {
    const s = ln.trim();
    if (!s || s.startsWith("#") || s.startsWith("!")) return;
    const parts = s.split(/[\s,;]+/).map(Number);
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      xs.push(parts[0]);
      ys.push(parts[1]);
      if (parts[1] > yMax) yMax = parts[1];
      if (parts[1] < yMin) yMin = parts[1];
    }
  });
  if (xs.length < 10) {
    if (typeof showToast === "function") showToast("Experimental file must contain at least 10 valid (2θ, Intensity) rows.", "warning");
    return;
  }
  // Baseline-subtract minimum & normalize 0..100 for R_p / R_wp overlay
  const base = Math.max(0, yMin);
  const span = Math.max(1e-9, yMax - base);
  const normYs = ys.map(y => Math.max(0, ((y - base) / span) * 100));
  XRD_SIM_STATE.expData = { name: f.name, xs, ys: normYs, rawYs: ys };
  const stEl = document.getElementById("xrd-exp-status");
  if (stEl) stEl.textContent = `${f.name} (${xs.length} pts)`;
  if (XRD_SIM_STATE.subView !== "compare") switchXrdSubView("compare");
  else renderXrdPlotAndTables();
}
window.handleXrdExperimentalUpload = handleXrdExperimentalUpload;

function clearXrdExperimental() {
  XRD_SIM_STATE.expData = null;
  const stEl = document.getElementById("xrd-exp-status");
  if (stEl) stEl.textContent = "None";
  renderXrdPlotAndTables();
}
window.clearXrdExperimental = clearXrdExperimental;

function clearXrdStructures() {
  XRD_SIM_STATE.cases = [];
  XRD_SIM_STATE.activeCaseId = null;
  XRD_SIM_STATE.hoverInfo = null;
  recomputeAndRenderXrd();
}
window.clearXrdStructures = clearXrdStructures;

function setXrdActiveCase(id) {
  XRD_SIM_STATE.activeCaseId = id;
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.setXrdActiveCase = setXrdActiveCase;

function toggleXrdCaseChecked(id, checked) {
  const c = XRD_SIM_STATE.cases.find(x => x.id === id);
  if (c) c.checked = Boolean(checked);
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.toggleXrdCaseChecked = toggleXrdCaseChecked;

function setAllXrdCasesChecked(val) {
  XRD_SIM_STATE.cases.forEach(c => { c.checked = Boolean(val); });
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.setAllXrdCasesChecked = setAllXrdCasesChecked;

function updateXrdCaseXVal(id, rawVal) {
  const c = XRD_SIM_STATE.cases.find(x => x.id === id);
  const v = parseFloat(rawVal);
  if (c && Number.isFinite(v)) {
    c.xVal = v;
    renderXrdCasesTable();
    renderXrdPlotAndTables();
  }
}
window.updateXrdCaseXVal = updateXrdCaseXVal;

function deleteXrdCase(id) {
  XRD_SIM_STATE.cases = XRD_SIM_STATE.cases.filter(x => x.id !== id);
  if (XRD_SIM_STATE.activeCaseId === id) {
    XRD_SIM_STATE.activeCaseId = XRD_SIM_STATE.cases[0]?.id || null;
  }
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.deleteXrdCase = deleteXrdCase;

function sortXrdCasesByParam() {
  XRD_SIM_STATE.cases.sort((a, b) => (a.xVal || 0) - (b.xVal || 0));
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.sortXrdCasesByParam = sortXrdCasesByParam;

function onXrdAnodeChange() {
  const key = document.getElementById("xrd-anode")?.value || "Cu_Ka1";
  const preset = XRD_ANODE_PRESETS[key];
  const lamInp = document.getElementById("xrd-lambda");
  if (lamInp && preset && key !== "custom") lamInp.value = preset.ka1.toFixed(5);
  recomputeAndRenderXrd();
}
window.onXrdAnodeChange = onXrdAnodeChange;

function onXrdCustomLambdaChange() {
  const sel = document.getElementById("xrd-anode");
  if (sel && sel.value !== "custom") sel.value = "custom";
  recomputeAndRenderXrd();
}
window.onXrdCustomLambdaChange = onXrdCustomLambdaChange;

function switchXrdSubView(viewKey, btnEl = null) {
  XRD_SIM_STATE.subView = viewKey || "powder";
  document.querySelectorAll("#tab-xrd .pd-subtab-btn").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-xrd-view") === XRD_SIM_STATE.subView);
  });
  const zoneSel = document.getElementById("xrd-saed-zone");
  if (zoneSel) zoneSel.style.display = XRD_SIM_STATE.subView === "reciprocal" ? "inline-block" : "none";
  resetXrdViewport(true);
  renderXrdPlotAndTables();
}
window.switchXrdSubView = switchXrdSubView;

function resetXrdViewport(silent = false) {
  if (typeof PlotViewportEngine !== "undefined") {
    const canvas = document.getElementById("xrd-main-canvas");
    if (canvas) PlotViewportEngine.reset(canvas, XRD_SIM_STATE.subView);
  }
  if (!silent) renderXrdPlotAndTables();
}
window.resetXrdViewport = resetXrdViewport;

function focusXrdPlotFormat() {
  if (typeof toggleCastepPlotStyleBar === "function") toggleCastepPlotStyleBar(true);
  else if (typeof showToast === "function") showToast("Plot Style Bar uses global CASTEP/Post-Data font & DPI settings.", "info");
}
window.focusXrdPlotFormat = focusXrdPlotFormat;

async function copyXrdToolShareUrl(btnEl = null) {
  const url = `${window.location.origin}${window.location.pathname}?tab=computation/other-tools/x-ray-diffraction`;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
    if (btnEl) {
      const old = btnEl.innerHTML;
      btnEl.innerHTML = "✅ Copied Link";
      setTimeout(() => { btnEl.innerHTML = old; }, 1500);
    }
    if (typeof showToast === "function") showToast(`🔗 Copied direct link: ${url}`, "success");
  } catch (_) {}
}
window.copyXrdToolShareUrl = copyXrdToolShareUrl;

// ============================================================================
// 4. Simulation Dispatch, KPI Dashboard, Tables & Comparison R-Factors
// ============================================================================

function _xrdGetActiveCase() {
  return XRD_SIM_STATE.cases.find(c => c.id === XRD_SIM_STATE.activeCaseId) || XRD_SIM_STATE.cases[0] || null;
}

function _xrdComputeExpComparison(sim, expData) {
  if (!sim || !expData || !expData.xs.length) return null;
  const xsS = sim.xs2t, ysS = sim.ysNorm;
  if (!xsS.length) return null;
  const xMin = xsS[0], xMax = xsS[xsS.length - 1], step = sim.params.step;
  const interpSim = (x) => {
    if (x < xMin || x > xMax) return 0;
    const f = (x - xMin) / step;
    const i0 = Math.max(0, Math.min(xsS.length - 2, Math.floor(f)));
    const t = f - i0;
    return ysS[i0] * (1 - t) + ysS[i0 + 1] * t;
  };
  let sumAbsDiff = 0, sumObs = 0, sumSqObs = 0, sumWResid = 0, dotProd = 0, normCalcSq = 0;
  const diffXs = [], diffObs = [], diffCalc = [], diffRes = [];
  for (let i = 0; i < expData.xs.length; i++) {
    const x = expData.xs[i];
    if (x < xMin || x > xMax) continue;
    const yo = expData.ys[i];
    const yc = interpSim(x);
    const d = yo - yc;
    const w = 1 / Math.max(1.0, yo + 1.0);
    sumAbsDiff += Math.abs(d);
    sumObs += yo;
    sumSqObs += w * yo * yo;
    sumWResid += w * d * d;
    dotProd += yo * yc;
    normCalcSq += yc * yc;
    diffXs.push(x); diffObs.push(yo); diffCalc.push(yc); diffRes.push(d);
  }
  if (!diffXs.length || sumObs <= 0) return null;
  const rp = (sumAbsDiff / sumObs) * 100;
  const rwp = Math.sqrt(sumWResid / Math.max(1e-9, sumSqObs)) * 100;
  const cosSim = dotProd / (Math.sqrt(diffObs.reduce((s, v) => s + v * v, 0) * normCalcSq) || 1);
  return { rp, rwp, cosSim, diffXs, diffObs, diffCalc, diffRes };
}

function recomputeAndRenderXrd() {
  const params = getXrdSimulationParams();
  XRD_SIM_STATE.cases.forEach(c => {
    c.sim = simulateXrdForCrystal(c.crystal, params);
  });
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.recomputeAndRenderXrd = recomputeAndRenderXrd;

function renderXrdCasesList() {
  const listEl = document.getElementById("xrd-cases-list");
  const cntEl = document.getElementById("xrd-cases-count");
  if (cntEl) cntEl.textContent = String(XRD_SIM_STATE.cases.length);
  if (!listEl) return;
  if (!XRD_SIM_STATE.cases.length) {
    listEl.innerHTML = '<div style="font-size:11px; color:#64748b; padding:6px 2px;">Load files, a folder, or a Demo preset.</div>';
    return;
  }
  const active = _xrdGetActiveCase();
  listEl.innerHTML = XRD_SIM_STATE.cases.map(c => {
    const isAct = active && c.id === active.id;
    const cr = c.crystal;
    return `
      <div class="xrd-case-row ${isAct ? "xrd-case-active" : ""}">
        <input type="radio" name="xrd-active-case" ${isAct ? "checked" : ""}
          onchange="setXrdActiveCase('${c.id}')" title="Select primary crystal to analyze" />
        <input type="checkbox" ${c.checked ? "checked" : ""}
          onchange="toggleXrdCaseChecked('${c.id}', this.checked)" title="Include in Multi-Phase Overlay" />
        <div class="xrd-case-meta" onclick="setXrdActiveCase('${c.id}')">
          <span class="xrd-case-name" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</span>
          <span class="xrd-case-sub">${escapeHtml(cr.formula)} · ${escapeHtml(cr.spaceGroup)} (${cr.atoms.length} atoms)</span>
        </div>
        <input type="number" class="xrd-case-x-inp" value="${c.xVal}" step="any"
          onchange="updateXrdCaseXVal('${c.id}', this.value)" title="Sweep Parameter X (e.g. T, P, Strain, Field)" />
        <button type="button" class="xrd-case-del" onclick="deleteXrdCase('${c.id}')" title="Remove structure">✕</button>
      </div>`;
  }).join("");
}

function renderXrdKpis() {
  const c = _xrdGetActiveCase();
  const sim = c?.sim;
  const cr = c?.crystal;
  const setHtml = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };

  if (!c || !cr || !sim) {
    setHtml("xrd-kpi-phase", "—");
    setHtml("xrd-kpi-phase-rows", "Load a structure or select a Benchmark Demo.");
    setHtml("xrd-kpi-cell", "—");
    setHtml("xrd-kpi-cell-rows", "Unit cell parameters, volume &amp; density.");
    setHtml("xrd-kpi-peak", "—");
    setHtml("xrd-kpi-peak-rows", "Dominant Bragg reflection &amp; statistics.");
    setHtml("xrd-kpi-match", "—");
    setHtml("xrd-kpi-match-rows", "Broadening, preferred orientation &amp; match.");
    return;
  }

  setHtml("xrd-kpi-phase", `${escapeHtml(cr.formula)} <span class="tr-unit">(${escapeHtml(cr.crystalSystem)})</span>`);
  setHtml("xrd-kpi-phase-rows", `
    <div>Space Group: <strong>${escapeHtml(cr.spaceGroup)}</strong></div>
    <div>Unit Cell Atoms: <strong>${cr.atoms.length}</strong> (Z = ${cr.formulaUnitsZ})</div>
  `);

  setHtml("xrd-kpi-cell", `${cr.volume.toFixed(2)} <span class="tr-unit">Å³ · ${cr.density.toFixed(3)} g/cm³</span>`);
  setHtml("xrd-kpi-cell-rows", `
    <div>a=${cr.a.toFixed(3)}, b=${cr.b.toFixed(3)}, c=${cr.c.toFixed(3)} Å</div>
    <div>α=${cr.alpha.toFixed(1)}°, β=${cr.beta.toFixed(1)}°, γ=${cr.gamma.toFixed(1)}°</div>
  `);

  const top = sim.topPeak;
  setHtml("xrd-kpi-peak", top ? `${escapeHtml(top.hkl)} @ ${top.twoTheta.toFixed(2)}°` : "None");
  setHtml("xrd-kpi-peak-rows", top ? `
    <div>d = <strong>${top.d.toFixed(4)} Å</strong> (Q = ${top.q.toFixed(3)} Å⁻¹)</div>
    <div>Allowed: <strong>${sim.allowedCount}</strong> · Extinct: <strong>${sim.extinctCount}</strong></div>
  ` : `<div>No peaks in range [${sim.params.twoThetaMin}°, ${sim.params.twoThetaMax}°]</div>`);

  const cmp = _xrdComputeExpComparison(sim, XRD_SIM_STATE.expData);
  if (cmp) {
    setHtml("xrd-kpi-match", `R_wp = ${cmp.rwp.toFixed(2)}% <span class="tr-unit">(cos=${cmp.cosSim.toFixed(3)})</span>`);
    setHtml("xrd-kpi-match-rows", `
      <div>R_p = <strong>${cmp.rp.toFixed(2)}%</strong> · λ = ${sim.params.lambda1.toFixed(4)} Å</div>
      <div>Texture r = <strong>${sim.params.marchR.toFixed(2)}</strong> along (${sim.params.prefHkl.join("")})</div>
    `);
  } else {
    const fwhmTop = top ? _xrdPeakFwhm(top.twoTheta, sim.params, sim.params.lambda1) : sim.params.fwhmInst;
    setHtml("xrd-kpi-match", `${escapeHtml(sim.params.anodeLabel)}`);
    setHtml("xrd-kpi-match-rows", `
      <div>FWHM₁ = <strong>${fwhmTop.toFixed(3)}°</strong> · Size D_c = ${sim.params.sizeNm > 0 ? sim.params.sizeNm + " nm" : "Inst. only"}</div>
      <div>Strain ε = ${sim.params.strainPct.toFixed(2)}% · March r = ${sim.params.marchR.toFixed(2)}</div>
    `);
  }
}

function sortXrdReflectionsTable(col) {
  if (XRD_SIM_STATE.sortCol === col) {
    XRD_SIM_STATE.sortDir = XRD_SIM_STATE.sortDir === "asc" ? "desc" : "asc";
  } else {
    XRD_SIM_STATE.sortCol = col;
    XRD_SIM_STATE.sortDir = (col === "irel" || col === "absF") ? "desc" : "asc";
  }
  document.querySelectorAll("#tab-xrd .xrd-th-sort").forEach(th => {
    th.classList.remove("sorted-asc", "sorted-desc");
    if (th.getAttribute("data-sort") === XRD_SIM_STATE.sortCol) {
      th.classList.add(XRD_SIM_STATE.sortDir === "asc" ? "sorted-asc" : "sorted-desc");
    }
  });
  renderXrdTableOnly();
}
window.sortXrdReflectionsTable = sortXrdReflectionsTable;

function renderXrdTableOnly() {
  const tbody = document.getElementById("xrd-hkl-tbody");
  const badge = document.getElementById("xrd-hkl-count");
  const c = _xrdGetActiveCase();
  const sim = c?.sim;
  if (!tbody) return;
  if (!sim || !sim.allRefs.length) {
    if (badge) badge.textContent = "0 peaks";
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:18px; color:#64748b;">Load a crystal structure or select a Benchmark Demo to compute Bragg reflections.</td></tr>';
    return;
  }
  const statusFilter = document.getElementById("xrd-hkl-status-filter")?.value || "allowed";
  const showExtChk = document.getElementById("xrd-show-extinct")?.checked;
  const effFilter = (statusFilter === "allowed" && showExtChk) ? "all" : statusFilter;
  const textFilter = (document.getElementById("xrd-hkl-filter")?.value || "").trim().toLowerCase();

  let list = sim.allRefs.filter(r => {
    if (effFilter === "allowed" && r.isExtinct) return false;
    if (effFilter === "extinct" && !r.isExtinct) return false;
    if (textFilter) {
      const s = `${r.hkl} ${r.d.toFixed(4)} ${r.twoTheta.toFixed(3)} ${r.isExtinct ? "extinct" : "allowed"}`.toLowerCase();
      if (!s.includes(textFilter)) return false;
    }
    return true;
  });

  const col = XRD_SIM_STATE.sortCol;
  const dir = XRD_SIM_STATE.sortDir === "asc" ? 1 : -1;
  list = list.slice().sort((a, b) => {
    if (col === "hkl") return a.hkl.localeCompare(b.hkl) * dir;
    if (col === "status") return ((a.isExtinct ? 1 : 0) - (b.isExtinct ? 1 : 0)) * dir;
    return ((a[col] ?? 0) - (b[col] ?? 0)) * dir;
  });

  if (badge) badge.textContent = `${list.length} peak${list.length === 1 ? "" : "s"}`;
  const capped = list.slice(0, 350);
  tbody.innerHTML = capped.map(r => {
    const stHtml = r.isExtinct
      ? '<span class="xrd-status-pill xrd-status-extinct">extinct</span>'
      : (r.irel >= 20 ? '<span class="xrd-status-pill xrd-status-strong">major</span>' : '<span class="xrd-status-pill xrd-status-allowed">allowed</span>');
    return `
      <tr>
        <td style="font-weight:700; font-family:monospace;">${escapeHtml(r.hkl)}</td>
        <td>${r.d.toFixed(4)}</td>
        <td style="font-weight:700; color:var(--primary);">${r.twoTheta.toFixed(3)}</td>
        <td>${r.q.toFixed(4)}</td>
        <td>${r.mult}</td>
        <td>${r.absF.toFixed(2)}</td>
        <td>${r.phaseDeg.toFixed(1)}</td>
        <td>${r.lp.toFixed(2)}</td>
        <td style="font-weight:700;">${r.irel.toFixed(2)}</td>
        <td>${stHtml}</td>
      </tr>`;
  }).join("") + (list.length > 350
    ? `<tr><td colspan="10" style="text-align:center; font-size:11px; color:#64748b;">Showing first 350 of ${list.length} reflections (use CSV / Excel export for full list).</td></tr>`
    : "");
}
window.renderXrdTableOnly = renderXrdTableOnly;

function renderXrdCasesTable() {
  const tbody = document.getElementById("xrd-cases-tbody");
  const badge = document.getElementById("xrd-cases-summary-badge");
  const list = XRD_SIM_STATE.cases.filter(c => c.sim);
  if (badge) badge.textContent = `${list.length} structure${list.length === 1 ? "" : "s"}`;
  if (!tbody) return;
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:14px; color:#64748b;">Upload multiple files or a calculation folder to compare peak shifts, unit cells, and phases.</td></tr>';
    return;
  }
  const refTheta = list[0]?.sim?.topPeak?.twoTheta;
  tbody.innerHTML = list.map((c, idx) => {
    const cr = c.crystal;
    const top = c.sim.topPeak;
    const dShift = (top && Number.isFinite(refTheta)) ? (top.twoTheta - refTheta) : 0;
    const shiftStr = idx === 0 ? "0.000 (ref)" : `${dShift >= 0 ? "+" : ""}${dShift.toFixed(3)}`;
    return `
      <tr style="${c.id === XRD_SIM_STATE.activeCaseId ? "background:var(--primary-tint);" : ""}" onclick="setXrdActiveCase('${c.id}')">
        <td style="font-weight:700;">${escapeHtml(c.name)}</td>
        <td>${c.xVal}</td>
        <td>${escapeHtml(cr.formula)}</td>
        <td>${escapeHtml(cr.spaceGroup)}</td>
        <td>${cr.a.toFixed(3)}, ${cr.b.toFixed(3)}, ${cr.c.toFixed(3)}</td>
        <td>${cr.volume.toFixed(2)}</td>
        <td style="font-family:monospace; font-weight:700;">${top ? escapeHtml(top.hkl) : "—"}</td>
        <td>${top ? top.twoTheta.toFixed(3) : "—"}</td>
        <td>${top ? top.d.toFixed(4) : "—"}</td>
        <td style="font-weight:700; color:${Math.abs(dShift) > 0.01 ? "var(--primary)" : "var(--text-secondary)"};">${shiftStr}</td>
      </tr>`;
  }).join("");
}

function renderXrdPlotAndTables() {
  renderXrdKpis();
  renderXrdTableOnly();
  renderXrdCasesTable();
  renderXrdPlotCanvas();
}
window.renderXrdPlotAndTables = renderXrdPlotAndTables;

// ============================================================================
// 5. Interactive Publication Canvas Renderer (4 Sub-Views + Viewport Zoom)
// ============================================================================

function _xrdGetXCoord(twoThetaDeg, lambda, mode) {
  const sinT = Math.sin((twoThetaDeg * Math.PI) / 360);
  if (mode === "q") return (4 * Math.PI * sinT) / lambda;
  if (mode === "invd") return (2 * sinT) / lambda;
  return twoThetaDeg;
}

function _xrdTransformIntensity(yPct, scaleMode) {
  if (scaleMode === "sqrt") return Math.sqrt(Math.max(0, yPct));
  if (scaleMode === "log") return Math.log10(Math.max(1e-2, yPct));
  return yPct;
}

function _xrdNiceTicks(lo, hi, nTarget = 6) {
  const span = Math.max(1e-9, hi - lo);
  const raw = span / Math.max(2, nTarget);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  let step = mag;
  if (norm <= 1.35) step = 1 * mag;
  else if (norm <= 3.0) step = 2 * mag;
  else if (norm <= 6.8) step = 5 * mag;
  else step = 10 * mag;
  const first = Math.ceil(lo / step - 1e-9) * step;
  const vals = [];
  for (let v = first; v <= hi + step * 1e-6; v += step) {
    vals.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(8)));
  }
  return { vals, step };
}

function _xrdFmtTick(v, step) {
  if (Math.abs(v) < 1e-9) return "0";
  const dec = step >= 1 ? 0 : (step >= 0.1 ? 1 : (step >= 0.01 ? 2 : 3));
  return (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(dec);
}

function _xrdFormatFormulaSci(f) {
  return String(f || "Crystal").replace(/([A-Za-z\)])(\d+(?:\.\d+)?)/g, "$1_{$2}");
}

function _xrdGetPalette() {
  if (typeof getPostDataColorPalette === "function") return getPostDataColorPalette();
  return ["#b45309", "#0f766e", "#2563eb", "#7c3aed", "#dc2626", "#059669", "#db2777", "#ea580c"];
}

function _xrdDrawSciOrText(ctx, text, x, y) {
  if (typeof drawSciText === "function") drawSciText(ctx, text, x, y);
  else ctx.fillText(String(text || "").replace(/[_{}]/g, ""), x, y);
}

function _xrdDrawSmartLegend(ctx, items, px, py, pw, ph, sampledPts, st) {
  if (typeof isPlotLegendVisible === "function" && !isPlotLegendVisible("xrd-main-canvas")) return;
  if (!items.length) return;
  const fPx = Math.max(10, Math.min(12.2, st.legendSize || 11.2));
  ctx.save();
  ctx.font = `600 ${fPx}px ${st.fontFamily}`;
  const maxW = Math.max(...items.map(it => ctx.measureText(it.label).width));
  const boxW = Math.min(pw * 0.48, maxW + 38);
  const rowH = 18;
  const boxH = items.length * rowH + 10;

  let lx = px + pw - boxW - 10;
  let ly = py + 10;
  if (window.PlotLegendPlacer && typeof PlotLegendPlacer.findBestPos === "function") {
    const pos = PlotLegendPlacer.findBestPos(px, py, pw, ph, boxW, boxH, sampledPts || [], { prefer: "tr", pad: 7 });
    if (pos) { lx = pos.x; ly = pos.y; }
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.fillRect(lx, ly, boxW, boxH);
  ctx.strokeRect(lx, ly, boxW, boxH);

  items.forEach((it, idx) => {
    const ry = ly + 15 + idx * rowH;
    ctx.strokeStyle = it.color;
    ctx.lineWidth = it.dash ? 1.8 : 2.2;
    if (it.dash) ctx.setLineDash([4, 3]); else ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(lx + 8, ry - 4); ctx.lineTo(lx + 24, ry - 4); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = st.inkColor || "#0f172a";
    ctx.textAlign = "left";
    _xrdDrawSciOrText(ctx, it.label, lx + 29, ry);
  });
  ctx.restore();
}

function _xrdDrawSingleAxisFrame(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, title, xLabel, yLabel, st) {
  const axWeight = st.boldAxes === false ? "" : "700 ";
  const xTkObj = _xrdNiceTicks(xLo, xHi, 7);
  const yTkObj = _xrdNiceTicks(yLo, yHi, 6);
  const toX = x => px + ((x - xLo) / (xHi - xLo)) * pw;
  const toY = y => py + ph - ((y - yLo) / (yHi - yLo)) * ph;
  const xPx = xTkObj.vals.map(toX);
  const yPx = yTkObj.vals.map(toY);

  if (typeof drawPubGridLines === "function") drawPubGridLines(ctx, px, py, pw, ph, st, xPx, yPx);

  ctx.save();
  ctx.fillStyle = st.inkColor || "#000000";
  ctx.font = `${axWeight}${st.titleSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  _xrdDrawSciOrText(ctx, title, px + pw / 2, py - 12);

  // Axis tick labels
  ctx.font = `${st.tickSize}px ${st.fontFamily}`;
  ctx.textBaseline = "top";
  xTkObj.vals.forEach((v, idx) => {
    const xp = xPx[idx];
    if (xp >= px - 2 && xp <= px + pw + 2) ctx.fillText(_xrdFmtTick(v, xTkObj.step), xp, py + ph + 6);
  });
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  yTkObj.vals.forEach((v, idx) => {
    const yp = yPx[idx];
    if (yp >= py - 2 && yp <= py + ph + 2) ctx.fillText(_xrdFmtTick(v, yTkObj.step), px - 7, yp);
  });

  // Axis titles
  ctx.font = `${axWeight}${st.axisLabelSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  _xrdDrawSciOrText(ctx, xLabel, px + pw / 2, py + ph + (st.tickSize || 12) + 25);
  ctx.save();
  ctx.translate(px - 46, py + ph / 2);
  ctx.rotate(-Math.PI / 2);
  _xrdDrawSciOrText(ctx, yLabel, 0, 0);
  ctx.restore();
  ctx.restore();

  if (typeof drawPubAxisBox === "function") {
    drawPubAxisBox(ctx, px, py, pw, ph, st, { xTicks: xPx, yTicks: yPx });
  } else {
    ctx.strokeStyle = st.inkColor || "#000000";
    ctx.lineWidth = st.borderWidth || 1.6;
    ctx.strokeRect(px, py, pw, ph);
  }
  return { toX, toY };
}

function renderXrdPlotCanvas(targetCanvas = null, dprOverride = null) {
  const canvas = targetCanvas || document.getElementById("xrd-main-canvas");
  if (!canvas) return;
  const isOffscreen = Boolean(targetCanvas);
  const st = typeof getCastepPlotStyle === "function"
    ? getCastepPlotStyle()
    : { fontFamily: '"Times New Roman", serif', titleSize: 14, axisLabelSize: 13, tickSize: 12, legendSize: 11, lineWidth: 1.8, borderWidth: 1.8, tickDir: "in", gridMode: "subtle", boldAxes: true, inkColor: "#000000" };

  const parentW = canvas.parentElement?.clientWidth || 860;
  const width = isOffscreen ? (Number(canvas.dataset.baseW) || 880) : Math.max(580, Math.min(980, parentW - 16));
  const subView = XRD_SIM_STATE.subView;
  const height = isOffscreen ? (Number(canvas.dataset.baseH) || (subView === "reciprocal" ? 640 : 480))
    : (subView === "reciprocal" ? 640 : 480);

  const dpr = dprOverride || (window._castepRenderDprOverride || ((typeof getCastepCanvasDpr === "function") ? getCastepCanvasDpr(width, height) : 2));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  if (!isOffscreen) {
    canvas.style.width = "100%";
    canvas.style.maxWidth = `${width}px`;
    canvas.style.height = "auto";
    canvas.dataset.baseW = String(width);
    canvas.dataset.baseH = String(height);
    canvas._logicalW = width;
    canvas._logicalH = height;
  }

  const activeCase = _xrdGetActiveCase();
  const sim = activeCase?.sim;
  if (!isOffscreen && !sim && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, {
      icon: "📡",
      title: "X-Ray Diffraction (XRD) Simulator",
      subtitle: "Upload *.cif, *.cell, *.xsd, *.castep, POSCAR files/folders, or select a Benchmark Demo.",
      minHeight: 360
    });
  } else if (!isOffscreen && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, null);
  }

  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  if (!sim) {
    canvas._vpPanels = [];
    canvas._subPanelRects = [];
    canvas._singlePanelExactTable = null;
    canvas._plotMeta = null;
    ctx.restore();
    return;
  }

  const xMode = document.getElementById("xrd-xaxis")?.value || "2theta";
  const yScale = document.getElementById("xrd-yscale")?.value || "linear";
  const showSticks = document.getElementById("xrd-show-sticks")?.checked !== false;
  const showLabels = document.getElementById("xrd-show-labels")?.checked !== false;
  const labelThresh = Math.max(1, parseFloat(document.getElementById("xrd-label-thresh")?.value) || 5);
  const pal = _xrdGetPalette();
  const xLabel = xMode === "q" ? "Scattering Vector Q (Å^{-1})" : (xMode === "invd" ? "Reciprocal Spacing 1/d (Å^{-1})" : "Diffraction Angle 2θ (deg.)");
  const yLabel = yScale === "sqrt" ? "Normalized Intensity (√I)" : (yScale === "log" ? "Log_{10} Relative Intensity" : "Relative Intensity (%)");
  const baseXLo = _xrdGetXCoord(sim.params.twoThetaMin, sim.params.lambda1, xMode);
  const baseXHi = _xrdGetXCoord(sim.params.twoThetaMax, sim.params.lambda1, xMode);

  const titleEl = document.getElementById("xrd-canvas-title");

  // ---------------- VIEW A: POWDER PROFILE ----------------
  if (subView === "powder") {
    if (titleEl) titleEl.textContent = `📡 Powder XRD Profile — ${activeCase.crystal.formula} (${sim.params.anodeLabel})`;
    const px = 72, py = 42, pw = width - 102, ph = height - 102;
    const baseYLo = yScale === "log" ? -1.8 : (showSticks ? -12 : 0);
    const baseYHi = yScale === "log" ? 2.35 : (yScale === "sqrt" ? 11.4 : 114);
    let xLo = baseXLo, xHi = baseXHi, yLo = baseYLo, yHi = baseYHi;
    const vp = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "powder", "A") : null;
    if (vp) {
      [xLo, xHi] = PlotViewportEngine.applyRange(baseXLo, baseXHi, vp, "x");
      [yLo, yHi] = PlotViewportEngine.applyRange(baseYLo, baseYHi, vp, "y");
    }

    const titleTxt = `${_xrdFormatFormulaSci(activeCase.crystal.formula)} (${activeCase.crystal.spaceGroup}) · ${sim.params.anodeLabel} (λ=${sim.params.lambda1.toFixed(4)} Å)`;
    const { toX, toY } = _xrdDrawSingleAxisFrame(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, titleTxt, xLabel, yLabel, st);

    ctx.save();
    ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();

    // Baseline y=0
    const yBase = toY(yScale === "log" ? -1.4 : 0);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(px, yBase); ctx.lineTo(px + pw, yBase); ctx.stroke();

    // Continuous profile fill + stroke
    const polyPts = [];
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < sim.xs2t.length; i++) {
      const xv = _xrdGetXCoord(sim.xs2t[i], sim.params.lambda1, xMode);
      const yv = _xrdTransformIntensity(sim.ysNorm[i], yScale);
      const cx = toX(xv), cy = toY(yv);
      polyPts.push([cx, cy]);
      if (!started) { ctx.moveTo(cx, cy); started = true; } else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = pal[0];
    ctx.lineWidth = Math.max(1.4, st.lineWidth || 1.8);
    ctx.stroke();

    // Soft area fill below curve
    if (polyPts.length > 2) {
      ctx.save();
      ctx.lineTo(polyPts[polyPts.length - 1][0], yBase);
      ctx.lineTo(polyPts[0][0], yBase);
      ctx.closePath();
      ctx.fillStyle = "rgba(180, 83, 9, 0.08)";
      ctx.fill();
      ctx.restore();
    }

    // Bragg ticks below baseline
    if (showSticks) {
      const yTickTop = toY(yScale === "log" ? -1.45 : -2);
      const yTickBot = toY(yScale === "log" ? -1.75 : -10);
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 1.25;
      sim.allowedRefs.forEach(r => {
        const rx = toX(_xrdGetXCoord(r.twoTheta, sim.params.lambda1, xMode));
        if (rx >= px && rx <= px + pw) {
          ctx.beginPath(); ctx.moveTo(rx, yTickTop); ctx.lineTo(rx, yTickBot); ctx.stroke();
        }
      });
    }

    // Collision-avoiding (hkl) labels on peaks
    if (showLabels) {
      const candidates = sim.allowedRefs.filter(r => r.irel >= labelThresh)
        .sort((a, b) => b.irel - a.irel).slice(0, 26);
      const placedBoxes = [];
      ctx.font = `700 ${Math.max(9.5, (st.tickSize || 11) - 1)}px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      candidates.forEach(r => {
        const xv = _xrdGetXCoord(r.twoTheta, sim.params.lambda1, xMode);
        if (xv < xLo || xv > xHi) return;
        const idx = Math.max(0, Math.min(sim.ysNorm.length - 1, Math.round((r.twoTheta - sim.params.twoThetaMin) / sim.params.step)));
        const yPeak = _xrdTransformIntensity(Math.max(r.irel * 0.9, sim.ysNorm[idx]), yScale);
        const cx = toX(xv), cy = toY(yPeak) - 4;
        if (cy < py + 14 || cy > py + ph - 6) return;
        const tw = ctx.measureText(r.hkl).width + 6;
        const box = { x1: cx - tw / 2, x2: cx + tw / 2, y1: cy - 12, y2: cy };
        const overlaps = placedBoxes.some(b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
        if (overlaps) return;
        placedBoxes.push(box);
        ctx.fillStyle = "#0f172a";
        ctx.fillText(r.hkl, cx, cy);
      });
    }

    // Hover crosshair guide
    if (XRD_SIM_STATE.hoverInfo && !window._castepExportHideSelection) {
      const hx = toX(XRD_SIM_STATE.hoverInfo.xCoord);
      if (hx >= px && hx <= px + pw) {
        ctx.strokeStyle = "rgba(37, 99, 235, 0.5)";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(hx, py); ctx.lineTo(hx, py + ph); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();

    // Smart legend placed cleanly avoiding peaks
    const legPts = [];
    if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(polyPts, px, py, pw, ph, legPts, 8);
    _xrdDrawSmartLegend(ctx, [
      { label: `${activeCase.crystal.formula} (Calc.)`, color: pal[0] },
      ...(showSticks ? [{ label: `Bragg Positions (${sim.allowedCount})`, color: "#0f766e" }] : [])
    ], px, py, pw, ph, legPts, st);

    canvas._vpPanels = [{ key: "A", label: "Powder XRD", px, py, pw, ph, hitX: 0, hitY: 0, hitW: width, hitH: height, baseX: [baseXLo, baseXHi], baseY: [baseYLo, baseYHi] }];
    canvas._subPanelRects = [];
    canvas._plotMeta = { px, py, pw, ph, xLo, xHi, xMode, toX, toY };
    canvas._singlePanelExactTable = () => ({
      title: `${activeCase.name} Powder XRD`,
      headers: [xMode === "q" ? "Q (A^-1)" : (xMode === "invd" ? "1/d (A^-1)" : "2theta (deg)"), "I_calc (%)", "I_scale"],
      rows: Array.from(sim.xs2t, (t, i) => [
        Number(_xrdGetXCoord(t, sim.params.lambda1, xMode).toFixed(5)),
        Number(sim.ysNorm[i].toFixed(4)),
        Number(_xrdTransformIntensity(sim.ysNorm[i], yScale).toFixed(4))
      ])
    });

  // ---------------- VIEW B: MULTI-PHASE & FOLDER OVERLAY ----------------
  } else if (subView === "overlay") {
    const selected = XRD_SIM_STATE.cases.filter(c => c.checked && c.sim);
    const list = selected.length ? selected : [activeCase];
    const overlayMode = document.getElementById("xrd-overlay-mode")?.value || "stack";
    const isStack = overlayMode === "stack";
    if (titleEl) titleEl.textContent = `📚 Multi-Structure & Folder Overlay (${list.length} Phase${list.length > 1 ? "s" : ""})`;
    const px = 72, py = 42, pw = width - 102, ph = height - 102;
    const stepOff = yScale === "log" ? 3.2 : (yScale === "sqrt" ? 11.5 : 108);
    const baseYLo = yScale === "log" ? -1.8 : 0;
    const baseYHi = isStack ? (baseYLo + list.length * stepOff + stepOff * 0.14) : (yScale === "log" ? 2.35 : (yScale === "sqrt" ? 11.4 : 114));
    let xLo = baseXLo, xHi = baseXHi, yLo = baseYLo, yHi = baseYHi;
    const vp = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "overlay", "A") : null;
    if (vp) {
      [xLo, xHi] = PlotViewportEngine.applyRange(baseXLo, baseXHi, vp, "x");
      [yLo, yHi] = PlotViewportEngine.applyRange(baseYLo, baseYHi, vp, "y");
    }

    const { toX, toY } = _xrdDrawSingleAxisFrame(
      ctx, px, py, pw, ph, xLo, xHi, yLo, yHi,
      `Multi-Structure XRD ${isStack ? "Waterfall Stack" : "Superimposed Overlay"} (λ = ${sim.params.lambda1.toFixed(4)} Å)`,
      xLabel, isStack ? "Normalized Intensity + Stack Offset" : yLabel, st
    );

    ctx.save();
    ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
    const legItems = [];
    const legPts = [];

    list.forEach((c, idx) => {
      const col = pal[idx % pal.length];
      const off = isStack ? idx * stepOff : 0;
      const cs = c.sim;
      const pts = [];
      ctx.beginPath();
      for (let i = 0; i < cs.xs2t.length; i++) {
        const xv = _xrdGetXCoord(cs.xs2t[i], cs.params.lambda1, xMode);
        const yv = off + _xrdTransformIntensity(cs.ysNorm[i], yScale);
        const cx = toX(xv), cy = toY(yv);
        pts.push([cx, cy]);
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1.4, st.lineWidth || 1.7);
      ctx.stroke();
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(pts, px, py, pw, ph, legPts, 10);

      if (isStack) {
        const labelTxt = (!c.isDemo && Number.isFinite(c.xVal) && list.length > 1) ? `${c.name} (X=${c.xVal})` : c.name;
        ctx.fillStyle = col;
        ctx.font = `700 ${Math.max(10, (st.tickSize || 11) - 0.5)}px ${st.fontFamily}`;
        ctx.textAlign = "right";
        ctx.fillText(labelTxt, px + pw - 8, toY(off + stepOff * 0.62));
      } else {
        legItems.push({ label: c.name, color: col });
      }
    });
    ctx.restore();

    if (!isStack && legItems.length) {
      _xrdDrawSmartLegend(ctx, legItems, px, py, pw, ph, legPts, st);
    }

    canvas._vpPanels = [{ key: "A", label: "Multi-Phase Overlay", px, py, pw, ph, hitX: 0, hitY: 0, hitW: width, hitH: height, baseX: [baseXLo, baseXHi], baseY: [baseYLo, baseYHi] }];
    canvas._subPanelRects = [];
    canvas._plotMeta = { px, py, pw, ph, xLo, xHi, xMode, toX, toY };
    canvas._singlePanelExactTable = () => ({
      title: "Multi-Phase XRD Overlay",
      headers: [xMode === "q" ? "Q (A^-1)" : (xMode === "invd" ? "1/d (A^-1)" : "2theta (deg)"), ...list.map(c => `${c.name}_I(%)`)],
      rows: Array.from(sim.xs2t, (t, i) => [
        Number(_xrdGetXCoord(t, sim.params.lambda1, xMode).toFixed(5)),
        ...list.map(c => Number((c.sim.ysNorm[i] ?? 0).toFixed(4)))
      ])
    });

  // ---------------- VIEW C: 2x2 RECIPROCAL, |F_hkl|, f(s), DEBYE-SCHERRER & SAED ----------------
  } else if (subView === "reciprocal") {
    if (titleEl) titleEl.textContent = `🎯 Reciprocal Diagnostics, Form Factors, 2D Debye–Scherrer & SAED — ${activeCase.crystal.formula}`;
    const halfW = width * 0.5, halfH = height * 0.5;
    const padL = 62, padR = 22, padT = 36, padB = 46;
    const pW = halfW - padL - padR, pH = halfH - padT - padB;

    // Panel A (top-left): |F_hkl| vs s = sin(theta)/lambda
    const aX = padL, aY = padT;
    const sHi = Math.max(0.5, ...sim.allRefs.map(r => r.s * 1.05));
    const fHi = Math.max(10, ...sim.allRefs.map(r => r.absF * 1.12));
    const vpA = (!isOffscreen && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("xrd-main-canvas", "reciprocal", "A") : null;
    const [axLo, axHi] = vpA ? PlotViewportEngine.applyRange(0, sHi, vpA, "x") : [0, sHi];
    const [ayLo, ayHi] = vpA ? PlotViewportEngine.applyRange(0, fHi, vpA, "y") : [0, fHi];
    const mA = _xrdDrawSingleAxisFrame(ctx, aX, aY, pW, pH, axLo, axHi, ayLo, ayHi, "(a) Structure Factor Amplitude |F_{hkl}|", "sinθ/λ (Å^{-1})", "|F_{hkl}| (electrons)", st);
    ctx.save(); ctx.beginPath(); ctx.rect(aX, aY, pW, pH); ctx.clip();
    sim.allowedRefs.forEach(r => {
      const sx = mA.toX(r.s), sy = mA.toY(r.absF), sy0 = mA.toY(0);
      ctx.strokeStyle = pal[0]; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(sx, sy0); ctx.lineTo(sx, sy); ctx.stroke();
      ctx.fillStyle = pal[0];
      ctx.beginPath(); ctx.arc(sx, sy, r.irel >= 20 ? 3.5 : 2.3, 0, Math.PI * 2); ctx.fill();
    });
    sim.allRefs.filter(r => r.isExtinct).slice(0, 60).forEach(r => {
      const sx = mA.toX(r.s), sy0 = mA.toY(0);
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(sx - 2, sy0 - 2, 4, 4);
    });
    ctx.restore();

    // Panel B (top-right): Waasmaier-Kirfel Atomic Form Factors f_j(s)
    const bX = halfW + padL, bY = padT;
    const uniqEls = Array.from(new Set(activeCase.crystal.atoms.map(a => a.element)));
    const f0Max = Math.max(10, ...uniqEls.map(el => _xrdAtomicFormFactor(el, 0) * 1.1));
    const vpB = (!isOffscreen && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("xrd-main-canvas", "reciprocal", "B") : null;
    const [bxLo, bxHi] = vpB ? PlotViewportEngine.applyRange(0, 1.5, vpB, "x") : [0, 1.5];
    const [byLo, byHi] = vpB ? PlotViewportEngine.applyRange(0, f0Max, vpB, "y") : [0, f0Max];
    const mB = _xrdDrawSingleAxisFrame(ctx, bX, bY, pW, pH, bxLo, bxHi, byLo, byHi, "(b) Waasmaier–Kirfel Form Factors f_{0}(s)", "sinθ/λ (Å^{-1})", "f_{0}(s) (electrons)", st);
    const fLegItems = [], fPts = [];
    ctx.save(); ctx.beginPath(); ctx.rect(bX, bY, pW, pH); ctx.clip();
    uniqEls.forEach((el, idx) => {
      const col = pal[idx % pal.length];
      const curvePts = [];
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const sv = bxLo + (i / 80) * (bxHi - bxLo);
        const fv = _xrdAtomicFormFactor(el, Math.max(0, sv));
        const cx = mB.toX(sv), cy = mB.toY(fv);
        curvePts.push([cx, cy]);
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = col; ctx.lineWidth = 2.0; ctx.stroke();
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(curvePts, bX, bY, pW, pH, fPts, 8);
      fLegItems.push({ label: `${el} (Z=${Math.round(_xrdAtomicFormFactor(el, 0))})`, color: col });
    });
    ctx.restore();
    _xrdDrawSmartLegend(ctx, fLegItems, bX, bY, pW, pH, fPts, st);

    // Panel C (bottom-left): 2D Debye-Scherrer Detector Rings
    const cX = 16, cY = halfH + 24, cW = halfW - 32, cH = halfH - 36;
    ctx.save();
    ctx.fillStyle = "#0b1120";
    ctx.fillRect(cX, cY, cW, cH);
    ctx.strokeStyle = st.inkColor || "#000000"; ctx.lineWidth = 1.4;
    ctx.strokeRect(cX, cY, cW, cH);
    const rCx = cX + cW * 0.5, rCy = cY + cH * 0.54;
    const rMaxPx = Math.min(cW, cH) * 0.42;
    const tLimit = Math.min(120, sim.params.twoThetaMax);
    sim.allowedRefs.forEach(r => {
      if (r.twoTheta > tLimit || r.irel < 0.8) return;
      const rad = (r.twoTheta / tLimit) * rMaxPx;
      const alpha = Math.min(0.95, 0.14 + 0.82 * Math.sqrt(r.irel / 100));
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, Math.min(3.5, 0.8 + (r.irel / 100) * 2.4));
      ctx.beginPath(); ctx.arc(rCx, rCy, rad, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath(); ctx.arc(rCx, rCy, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${st.boldAxes === false ? "" : "700 "}${st.titleSize - 1}px ${st.fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText(`(c) 2D Debye–Scherrer Rings (2θ ≤ ${tLimit.toFixed(0)}°)`, rCx, cY + 18);
    ctx.restore();

    // Panel D (bottom-right): SAED Reciprocal Spot Zone Pattern
    const dX = halfW + 16, dY = halfH + 24, dW = halfW - 32, dH = halfH - 36;
    const zone = document.getElementById("xrd-saed-zone")?.value || "001";
    ctx.save();
    ctx.fillStyle = "#090d16";
    ctx.fillRect(dX, dY, dW, dH);
    ctx.strokeStyle = st.inkColor || "#000000"; ctx.lineWidth = 1.4;
    ctx.strokeRect(dX, dY, dW, dH);
    const sCx = dX + dW * 0.5, sCy = dY + dH * 0.54;
    const maxS = Math.min(cW, cH) * 0.40;
    const b1 = activeCase.crystal.recip.b1, b2 = activeCase.crystal.recip.b2, b3 = activeCase.crystal.recip.b3;
    const norm2d = v => Math.sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]) || 1;
    // Project selected zone axis plane vectors cleanly
    let uVec = b1, vVec = b2;
    if (zone === "100") { uVec = b2; vVec = b3; }
    else if (zone === "010") { uVec = b1; vVec = b3; }
    const uN = norm2d(uVec), eU = uVec.map(x => x / uN);
    const dotV = vVec[0]*eU[0] + vVec[1]*eU[1] + vVec[2]*eU[2];
    const vOrthRaw = [vVec[0] - dotV*eU[0], vVec[1] - dotV*eU[1], vVec[2] - dotV*eU[2]];
    const vN = norm2d(vOrthRaw), eV = vOrthRaw.map(x => x / vN);
    const projMax = Math.max(0.8, 1 / Math.max(0.7, sim.dMin));

    const maxF0 = Math.max(10, ...sim.rawVectors.map(v => v.absF));
    sim.rawVectors.forEach(rv => {
      const matchZone = (zone === "001" && rv.l === 0) || (zone === "100" && rv.h === 0) || (zone === "010" && rv.k === 0);
      if (!matchZone) return;
      const pu = rv.gx*eU[0] + rv.gy*eU[1] + rv.gz*eU[2];
      const pv = rv.gx*eV[0] + rv.gy*eV[1] + rv.gz*eV[2];
      [1, -1].forEach(sgn => {
        const sx = sCx + (sgn * pu / projMax) * maxS;
        const sy = sCy - (sgn * pv / projMax) * maxS;
        if (sx < dX + 10 || sx > dX + dW - 10 || sy < dY + 26 || sy > dY + dH - 10) return;
        if (rv.isExtinct) {
          ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(sx - 2.5, sy - 2.5); ctx.lineTo(sx + 2.5, sy + 2.5);
          ctx.moveTo(sx - 2.5, sy + 2.5); ctx.lineTo(sx + 2.5, sy - 2.5); ctx.stroke();
        } else {
          const rad = 2.0 + 5.2 * Math.sqrt(rv.absF / maxF0);
          ctx.fillStyle = "#fde047";
          ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
        }
      });
    });
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(sCx, sCy, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${st.boldAxes === false ? "" : "700 "}${st.titleSize - 1}px ${st.fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText(`(d) Reciprocal SAED Zone [${zone}]*`, sCx, dY + 18);
    ctx.restore();

    canvas._vpPanels = [
      { key: "A", label: "|F_hkl| Structure Factor", px: aX, py: aY, pw: pW, ph: pH, hitX: 0, hitY: 0, hitW: halfW, hitH: halfH, baseX: [0, sHi], baseY: [0, fHi] },
      { key: "B", label: "Atomic Form Factors f0(s)", px: bX, py: bY, pw: pW, ph: pH, hitX: halfW, hitY: 0, hitW: halfW, hitH: halfH, baseX: [0, 1.5], baseY: [0, f0Max] }
    ];
    canvas._subPanelRects = [
      { key: "A", label: "(a) |F_hkl|", pngName: "XRD_StructureFactors.png", x: 0, y: 0, w: halfW, h: halfH,
        buildExactTable: () => ({ title: "Structure Factors |F_hkl|", headers: ["hkl", "sin(theta)/lambda", "d (A)", "mult", "|F_hkl|", "I_rel (%)"], rows: sim.allowedRefs.map(r => [r.hkl, Number(r.s.toFixed(5)), Number(r.d.toFixed(4)), r.mult, Number(r.absF.toFixed(3)), Number(r.irel.toFixed(3))]) }) },
      { key: "B", label: "(b) Form Factors f0(s)", pngName: "XRD_FormFactors.png", x: halfW, y: 0, w: halfW, h: halfH,
        buildExactTable: () => ({ title: "Waasmaier-Kirfel Atomic Form Factors", headers: ["sin(theta)/lambda (A^-1)", ...uniqEls], rows: Array.from({ length: 61 }, (_, i) => { const sv = i * 0.025; return [Number(sv.toFixed(4)), ...uniqEls.map(el => Number(_xrdAtomicFormFactor(el, sv).toFixed(4)))]; }) }) },
      { key: "C", label: "(c) 2D Debye-Scherrer", pngName: "XRD_DebyeScherrer.png", x: 0, y: halfH, w: halfW, h: halfH,
        buildExactTable: () => ({ title: "2D Ring Reflections", headers: ["hkl", "2theta (deg)", "d (A)", "I_rel (%)"], rows: sim.allowedRefs.map(r => [r.hkl, Number(r.twoTheta.toFixed(3)), Number(r.d.toFixed(4)), Number(r.irel.toFixed(2))]) }) },
      { key: "D", label: `(d) SAED [${zone}]*`, pngName: "XRD_SAED_Zone.png", x: halfW, y: halfH, w: halfW, h: halfH,
        buildExactTable: () => ({ title: `SAED [${zone}]* Reciprocal Spots`, headers: ["h", "k", "l", "d (A)", "|F_hkl|", "status"], rows: sim.rawVectors.filter(rv => (zone==="001"?rv.l===0:(zone==="100"?rv.h===0:rv.k===0))).map(rv => [rv.h, rv.k, rv.l, Number(rv.d.toFixed(4)), Number(rv.absF.toFixed(3)), rv.isExtinct ? "extinct" : "allowed"]) }) }
    ];
    canvas._plotMeta = null;
    canvas._singlePanelExactTable = null;

  // ---------------- VIEW D: EXPERIMENTAL VS SIMULATED MATCH ----------------
  } else if (subView === "compare") {
    if (titleEl) titleEl.textContent = `🔬 Experimental vs. Simulated XRD Residual — ${activeCase.crystal.formula}`;
    const px = 72, py = 42, pw = width - 102, phTop = height * 0.60, gap = 22, phBot = height - py - phTop - gap - 46;
    const pyBot = py + phTop + gap;
    const cmp = _xrdComputeExpComparison(sim, XRD_SIM_STATE.expData);

    const vpA = (!isOffscreen && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("xrd-main-canvas", "compare", "A") : null;
    const [xLo, xHi] = vpA ? PlotViewportEngine.applyRange(sim.params.twoThetaMin, sim.params.twoThetaMax, vpA, "x") : [sim.params.twoThetaMin, sim.params.twoThetaMax];
    const [yLo, yHi] = vpA ? PlotViewportEngine.applyRange(-4, 112, vpA, "y") : [-4, 112];

    const mTop = _xrdDrawSingleAxisFrame(
      ctx, px, py, pw, phTop, xLo, xHi, yLo, yHi,
      cmp ? `${activeCase.crystal.formula}: Experimental vs. Simulated (R_p=${cmp.rp.toFixed(2)}%, R_{wp}=${cmp.rwp.toFixed(2)}%)`
          : `${activeCase.crystal.formula}: Upload Experimental .xy / .csv to Compute R_p & R_{wp}`,
      "", "Normalized Intensity (%)", st
    );

    ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, phTop); ctx.clip();
    const legPts = [], legItems = [{ label: "Simulated I_{calc}", color: pal[0] }];
    const calcPts = [];
    ctx.beginPath();
    for (let i = 0; i < sim.xs2t.length; i++) {
      const cx = mTop.toX(sim.xs2t[i]), cy = mTop.toY(sim.ysNorm[i]);
      calcPts.push([cx, cy]);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = pal[0]; ctx.lineWidth = 2.0; ctx.stroke();
    if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(calcPts, px, py, pw, phTop, legPts, 8);

    if (cmp) {
      legItems.unshift({ label: `Exp: ${XRD_SIM_STATE.expData.name}`, color: "#1e293b", dash: true });
      const stride = Math.max(1, Math.floor(cmp.diffXs.length / 450));
      ctx.strokeStyle = "#1e293b"; ctx.fillStyle = "#ffffff"; ctx.lineWidth = 1.25;
      for (let i = 0; i < cmp.diffXs.length; i += stride) {
        const ex = mTop.toX(cmp.diffXs[i]), ey = mTop.toY(cmp.diffObs[i]);
        ctx.beginPath(); ctx.arc(ex, ey, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
    _xrdDrawSmartLegend(ctx, legItems, px, py, pw, phTop, legPts, st);

    // Difference residual panel below
    let rMaxAbs = 15;
    if (cmp) rMaxAbs = Math.max(10, ...cmp.diffRes.map(v => Math.abs(v) * 1.15));
    const mBot = _xrdDrawSingleAxisFrame(ctx, px, pyBot, pw, phBot, xLo, xHi, -rMaxAbs, rMaxAbs, "", "Diffraction Angle 2θ (deg.)", "I_{obs} − I_{calc}", st);
    ctx.save(); ctx.beginPath(); ctx.rect(px, pyBot, pw, phBot); ctx.clip();
    ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, mBot.toY(0)); ctx.lineTo(px + pw, mBot.toY(0)); ctx.stroke();
    if (cmp) {
      ctx.beginPath();
      for (let i = 0; i < cmp.diffXs.length; i++) {
        const rx = mBot.toX(cmp.diffXs[i]), ry = mBot.toY(cmp.diffRes[i]);
        if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
      }
      ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 1.5; ctx.stroke();
    } else {
      ctx.fillStyle = "#64748b"; ctx.font = `12px ${st.fontFamily}`; ctx.textAlign = "center";
      ctx.fillText("Load a 2-column (2θ, Intensity) experimental pattern in the left sidebar to inspect difference profile.", px + pw / 2, pyBot + phBot / 2);
    }
    ctx.restore();

    canvas._vpPanels = [{ key: "A", label: "Exp vs Sim", px, py, pw, ph: phTop, hitX: 0, hitY: 0, hitW: width, hitH: pyBot + phBot, baseX: [sim.params.twoThetaMin, sim.params.twoThetaMax], baseY: [-4, 112] }];
    canvas._subPanelRects = [];
    canvas._plotMeta = { px, py, pw, ph: phTop, xLo, xHi, xMode: "2theta", toX: mTop.toX, toY: mTop.toY };
    canvas._singlePanelExactTable = cmp ? () => ({
      title: "Experimental vs Simulated XRD Profile",
      headers: ["2theta (deg)", "I_obs (%)", "I_calc (%)", "I_obs - I_calc"],
      rows: cmp.diffXs.map((x, i) => [Number(x.toFixed(4)), Number(cmp.diffObs[i].toFixed(4)), Number(cmp.diffCalc[i].toFixed(4)), Number(cmp.diffRes[i].toFixed(4))])
    }) : null;
  }

  ctx.restore();
}
window.renderXrdPlotCanvas = renderXrdPlotCanvas;

// ============================================================================
// 6. Clipboard Copy & Wide CSV / Multi-Sheet Native Excel Export
// ============================================================================

function copyXrdHD() {
  if (typeof copyCastepCanvasHD === "function") copyCastepCanvasHD("xrd-main-canvas", "XRD_Diffraction_Plot");
}
window.copyXrdHD = copyXrdHD;

function copyXrdTSV() {
  if (typeof copyCastepSubPanelData === "function") copyCastepSubPanelData("xrd-main-canvas", null);
}
window.copyXrdTSV = copyXrdTSV;

function exportXrdPNG() {
  const name = (_xrdGetActiveCase()?.crystal?.formula || "XRD") + "_Pattern.png";
  if (typeof exportCastepCanvasPNG === "function") exportCastepCanvasPNG("xrd-main-canvas", name);
}
window.exportXrdPNG = exportXrdPNG;

function exportXrdCSV() {
  const c = _xrdGetActiveCase();
  if (!c || !c.sim) {
    if (typeof showToast === "function") showToast("No XRD calculation available to export.", "warning");
    return;
  }
  const sim = c.sim;
  const headers = ["h", "k", "l", "hkl", "d_A", "two_theta_deg", "Q_invA", "multiplicity", "abs_F", "phase_deg", "LP_factor", "MarchDollase_tex", "I_rel_pct", "status"];
  const rows = sim.allRefs.map(r => [
    r.h, r.k, r.l, r.hkl,
    Number(r.d.toFixed(5)), Number(r.twoTheta.toFixed(4)), Number(r.q.toFixed(5)),
    r.mult, Number(r.absF.toFixed(4)), Number(r.phaseDeg.toFixed(2)),
    Number(r.lp.toFixed(4)), Number(r.texFactor.toFixed(4)), Number(r.irel.toFixed(3)),
    r.isExtinct ? "extinct" : "allowed"
  ]);
  const csv = typeof buildCsvString === "function" ? buildCsvString(headers, rows) : [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
  if (typeof triggerBlobDownload === "function") {
    triggerBlobDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${c.crystal.formula}_XRD_Reflections.csv`);
  }
}
window.exportXrdCSV = exportXrdCSV;

function exportXrdXLSX() {
  const c = _xrdGetActiveCase();
  if (!c || !c.sim) {
    if (typeof showToast === "function") showToast("No XRD calculation available to export.", "warning");
    return;
  }
  const sim = c.sim;
  const sheets = [
    {
      name: "Profile_2theta_I",
      headers: ["2theta (deg)", "d (A)", "Q (A^-1)", "I_calc (%)"],
      rows: Array.from(sim.xs2t, (t, i) => {
        const s = Math.sin((t * Math.PI) / 360) / sim.params.lambda1;
        const d = s > 1e-6 ? 1 / (2 * s) : 0;
        const q = s * 4 * Math.PI;
        return [Number(t.toFixed(4)), Number(d.toFixed(5)), Number(q.toFixed(5)), Number(sim.ysNorm[i].toFixed(4))];
      })
    },
    {
      name: "Bragg_Reflections",
      headers: ["h", "k", "l", "hkl", "d (A)", "2theta (deg)", "Q (A^-1)", "mult", "|F_hkl|", "phase (deg)", "LP", "I_rel (%)", "status"],
      rows: sim.allRefs.map(r => [
        r.h, r.k, r.l, r.hkl,
        Number(r.d.toFixed(5)), Number(r.twoTheta.toFixed(4)), Number(r.q.toFixed(5)),
        r.mult, Number(r.absF.toFixed(4)), Number(r.phaseDeg.toFixed(2)),
        Number(r.lp.toFixed(4)), Number(r.irel.toFixed(3)), r.isExtinct ? "extinct" : "allowed"
      ])
    }
  ];
  if (XRD_SIM_STATE.cases.length > 1) {
    sheets.push({
      name: "Multi_Structure_Summary",
      headers: ["Case", "Sweep X", "Formula", "Space Group", "a (A)", "b (A)", "c (A)", "V (A^3)", "Top hkl", "Top 2theta (deg)", "Top d (A)"],
      rows: XRD_SIM_STATE.cases.filter(x => x.sim).map(x => [
        x.name, x.xVal, x.crystal.formula, x.crystal.spaceGroup,
        Number(x.crystal.a.toFixed(4)), Number(x.crystal.b.toFixed(4)), Number(x.crystal.c.toFixed(4)),
        Number(x.crystal.volume.toFixed(3)),
        x.sim.topPeak ? x.sim.topPeak.hkl : "", x.sim.topPeak ? Number(x.sim.topPeak.twoTheta.toFixed(4)) : "",
        x.sim.topPeak ? Number(x.sim.topPeak.d.toFixed(5)) : ""
      ])
    });
  }
  if (typeof buildXlsxBlob === "function" && typeof triggerBlobDownload === "function") {
    const blob = buildXlsxBlob(sheets);
    if (blob) triggerBlobDownload(blob, `${c.crystal.formula}_XRD_Analysis.xlsx`);
  }
}
window.exportXrdXLSX = exportXrdXLSX;

// ============================================================================
// 7. Initialization, Drag-Drop, Hover Readout & Context Menu Binding
// ============================================================================

function initXrdSimulatorTab() {
  populateXrdLibrarySelect();

  const dz = document.getElementById("xrd-dropzone");
  if (dz && !XRD_SIM_STATE.dragBound) {
    XRD_SIM_STATE.dragBound = true;
    ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => {
      e.preventDefault(); e.stopPropagation(); dz.classList.add("pd-drop-active");
    }));
    ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => {
      e.preventDefault(); e.stopPropagation(); dz.classList.remove("pd-drop-active");
    }));
    dz.addEventListener("drop", async e => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) await handleXrdFilesUpload({ target: { files } }, true, false);
    });
  }

  const canvas = document.getElementById("xrd-main-canvas");
  if (canvas && !XRD_SIM_STATE.mouseBound) {
    XRD_SIM_STATE.mouseBound = true;
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset • Right-Click: Copy HD/TSV";

    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["xrd-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["xrd-main-canvas"] = {
        label: "X-Ray Diffraction Analysis",
        pngName: "XRD_Diffraction_Profile.png",
        dataItems: []
      };
    }
    canvas.addEventListener("contextmenu", ev => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("xrd-main-canvas", ev.clientX, ev.clientY);
      }
    });

    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => Boolean(_xrdGetActiveCase()?.sim),
        getViewKey: () => XRD_SIM_STATE.subView,
        getPanels: () => canvas._vpPanels || [],
        onRender: () => renderXrdPlotCanvas()
      });
    }

    canvas.addEventListener("mousemove", ev => {
      const c = _xrdGetActiveCase();
      const sim = c?.sim;
      const meta = canvas._plotMeta;
      const readout = document.getElementById("xrd-plot-readout");
      if (!sim || !meta) return;
      const rect = canvas.getBoundingClientRect();
      const { w: cw, h: ch } = typeof getCanvasLogicalSize === "function"
        ? getCanvasLogicalSize(canvas) : { w: rect.width, h: rect.height };
      const mx = ((ev.clientX - rect.left) / (rect.width || 1)) * cw;
      const my = ((ev.clientY - rect.top) / (rect.height || 1)) * ch;
      if (mx < meta.px || mx > meta.px + meta.pw || my < meta.py || my > meta.py + meta.ph) {
        if (XRD_SIM_STATE.hoverInfo) { XRD_SIM_STATE.hoverInfo = null; renderXrdPlotCanvas(); }
        return;
      }
      const xCoord = meta.xLo + ((mx - meta.px) / meta.pw) * (meta.xHi - meta.xLo);
      let twoTheta = xCoord;
      if (meta.xMode === "q") {
        const s = Math.min(0.9999, (xCoord * sim.params.lambda1) / (4 * Math.PI));
        twoTheta = (360 / Math.PI) * Math.asin(Math.max(0, s));
      } else if (meta.xMode === "invd") {
        const s = Math.min(0.9999, 0.5 * xCoord * sim.params.lambda1);
        twoTheta = (360 / Math.PI) * Math.asin(Math.max(0, s));
      }
      const sinT = Math.sin((twoTheta * Math.PI) / 360);
      const d = sinT > 1e-6 ? sim.params.lambda1 / (2 * sinT) : Infinity;
      const q = sinT > 1e-6 ? (4 * Math.PI * sinT) / sim.params.lambda1 : 0;

      let near = null, nearDist = Infinity;
      sim.allowedRefs.forEach(r => {
        const d2t = Math.abs(r.twoTheta - twoTheta);
        if (d2t < nearDist) { nearDist = d2t; near = r; }
      });
      XRD_SIM_STATE.hoverInfo = { xCoord };
      renderXrdPlotCanvas();
      if (readout) {
        const nearHtml = near && nearDist < 5.0
          ? `&nbsp;|&nbsp; Nearest Bragg: <strong style="color:var(--primary);">${escapeHtml(near.hkl)}</strong> @ <strong>${near.twoTheta.toFixed(3)}°</strong> (d=${near.d.toFixed(4)} Å, |F|=${near.absF.toFixed(2)}, m=${near.mult}, I=${near.irel.toFixed(1)}%)`
          : "";
        readout.innerHTML = `2θ = <strong>${twoTheta.toFixed(3)}°</strong> · d = <strong>${Number.isFinite(d) ? d.toFixed(4) : "∞"} Å</strong> · Q = <strong>${q.toFixed(4)} Å⁻¹</strong>${nearHtml}`;
      }
    });

    canvas.addEventListener("mouseleave", () => {
      if (XRD_SIM_STATE.hoverInfo) {
        XRD_SIM_STATE.hoverInfo = null;
        renderXrdPlotCanvas();
      }
    });
  }

  // Load default Si Diamond standard benchmark automatically on first open if nothing loaded yet
  if (!XRD_SIM_STATE.initialized) {
    XRD_SIM_STATE.initialized = true;
    if (!XRD_SIM_STATE.cases.length) {
      loadXrdDemoPreset("si_diamond");
      return;
    }
  }
  recomputeAndRenderXrd();
}
window.initXrdSimulatorTab = initXrdSimulatorTab;
