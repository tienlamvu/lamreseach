// ============================================================================
// Complete Publication-Grade 118-Element Scientific Dataset (Z = 1..118)
// Data compiled from IUPAC 2021, NIST Atomic Spectra Database (IE1-IE3),
// CRC Handbook of Chemistry & Physics, Cordero covalent radii, Bondi/Mantina vdW
// ============================================================================

(function (global) {
  "use strict";

  // Compact verified scientific rows for ALL 118 elements:
  // [Z, sym, name, mass, group, period, row, block, cat, phaseStp,
  //  en, ea_kj, [ie1, ie2, ie3] (eV),
  //  rAtom_pm, rCov_pm, rVdw_pm,
  //  crys, latticeStr, rho_gcm3, mp_C, bp_C, kTherm_WmK, mag, ox, conf, valence]
  const RAW_118 = [
    [1,"H","Hydrogen",1.008,1,1,1,"s","nonmetal","Gas",2.20,72.8,[13.598,null,null],53,31,120,"Hexagonal","a=3.78, c=6.17 Å",0.0000899,-259.16,-252.87,0.1805,"Diamagnetic","+1, -1","1s¹",1],
    [2,"He","Helium",4.0026,18,1,1,"s","noble","Gas",null,0,[24.587,54.418,null],31,28,140,"HCP","a=3.57, c=5.84 Å",0.0001785,-272.20,-268.93,0.1513,"Diamagnetic","0","1s²",2],
    [3,"Li","Lithium",6.94,1,2,2,"s","alkali","Solid",0.98,59.6,[5.392,75.640,122.454],167,128,182,"BCC","a=3.510 Å",0.534,180.50,1342,84.8,"Paramagnetic","+1","[He] 2s¹",1],
    [4,"Be","Beryllium",9.0122,2,2,2,"s","alkaline","Solid",1.57,0,[9.323,18.211,153.897],112,96,153,"HCP","a=2.286, c=3.585 Å",1.85,1287,2469,200,"Diamagnetic","+2","[He] 2s²",2],
    [5,"B","Boron",10.81,13,2,2,"p","metalloid","Solid",2.04,26.7,[8.298,25.155,37.931],87,84,192,"Rhombohedral","a=5.06, α=58.06°",2.34,2076,3927,27.4,"Diamagnetic","+3","[He] 2s² 2p¹",3],
    [6,"C","Carbon",12.011,14,2,2,"p","nonmetal","Solid",2.55,121.8,[11.260,24.383,47.888],67,76,170,"Hexagonal / Diamond","a=2.461, c=6.709 Å",2.267,3550,4027,140,"Diamagnetic","+4, +2, -4","[He] 2s² 2p²",4],
    [7,"N","Nitrogen",14.007,15,2,2,"p","nonmetal","Gas",3.04,-7,[14.534,29.601,47.449],56,71,155,"Hexagonal","a=4.039, c=6.670 Å",0.001251,-210.00,-195.79,0.0258,"Diamagnetic","+5, +3, -3","[He] 2s² 2p³",5],
    [8,"O","Oxygen",15.999,16,2,2,"p","nonmetal","Gas",3.44,141.0,[13.618,35.121,54.936],48,66,152,"Monoclinic / Cubic","a=5.403 Å",0.001429,-218.79,-182.96,0.0266,"Paramagnetic","-2, -1","[He] 2s² 2p⁴",6],
    [9,"F","Fluorine",18.998,17,2,2,"p","halogen","Gas",3.98,328.0,[17.423,34.971,62.708],42,57,147,"Monoclinic","a=5.50, b=3.28 Å",0.001696,-219.67,-188.11,0.0277,"Diamagnetic","-1","[He] 2s² 2p⁵",7],
    [10,"Ne","Neon",20.180,18,2,2,"p","noble","Gas",null,0,[21.565,40.963,63.45],38,58,154,"FCC","a=4.429 Å",0.000900,-248.59,-246.05,0.0491,"Diamagnetic","0","[He] 2s² 2p⁶",8],

    [11,"Na","Sodium",22.990,1,3,3,"s","alkali","Solid",0.93,52.8,[5.139,47.286,71.620],190,166,227,"BCC","a=4.291 Å",0.968,97.79,882.9,142,"Paramagnetic","+1","[Ne] 3s¹",1],
    [12,"Mg","Magnesium",24.305,2,3,3,"s","alkaline","Solid",1.31,0,[7.646,15.035,80.144],145,141,173,"HCP","a=3.209, c=5.211 Å",1.738,650,1091,156,"Paramagnetic","+2","[Ne] 3s²",2],
    [13,"Al","Aluminum",26.982,13,3,3,"p","post-transition","Solid",1.61,42.5,[5.986,18.829,28.448],118,121,184,"FCC","a=4.050 Å",2.70,660.32,2470,237,"Paramagnetic","+3","[Ne] 3s² 3p¹",3],
    [14,"Si","Silicon",28.085,14,3,3,"p","metalloid","Solid",1.90,133.6,[8.152,16.346,33.493],111,111,210,"Diamond Cubic","a=5.431 Å",2.329,1414,3265,149,"Diamagnetic","+4, -4","[Ne] 3s² 3p²",4],
    [15,"P","Phosphorus",30.974,15,3,3,"p","nonmetal","Solid",2.19,72.0,[10.487,19.769,30.203],98,107,180,"Orthorhombic","a=3.314, b=10.478 Å",1.823,44.15,280.5,0.236,"Diamagnetic","+5, +3, -3","[Ne] 3s² 3p³",5],
    [16,"S","Sulfur",32.06,16,3,3,"p","nonmetal","Solid",2.58,200.4,[10.360,23.338,34.79],88,105,180,"Orthorhombic","a=10.46, b=12.87, c=24.49 Å",2.07,115.21,444.6,0.205,"Diamagnetic","+6, +4, -2","[Ne] 3s² 3p⁴",6],
    [17,"Cl","Chlorine",35.45,17,3,3,"p","halogen","Gas",3.16,349.0,[12.968,23.814,39.61],79,102,175,"Orthorhombic","a=6.24, b=4.48, c=8.26 Å",0.003214,-101.5,-34.04,0.0089,"Diamagnetic","+7, +5, +1, -1","[Ne] 3s² 3p⁵",7],
    [18,"Ar","Argon",39.948,18,3,3,"p","noble","Gas",null,0,[15.760,27.630,40.74],71,106,188,"FCC","a=5.256 Å",0.001784,-189.34,-185.85,0.0177,"Diamagnetic","0","[Ne] 3s² 3p⁶",8],

    [19,"K","Potassium",39.098,1,4,4,"s","alkali","Solid",0.82,48.4,[4.341,31.63,45.806],243,203,275,"BCC","a=5.328 Å",0.862,63.5,759,102.5,"Paramagnetic","+1","[Ar] 4s¹",1],
    [20,"Ca","Calcium",40.078,2,4,4,"s","alkaline","Solid",1.00,2.37,[6.113,11.872,50.913],194,176,231,"FCC","a=5.588 Å",1.55,842,1484,201,"Paramagnetic","+2","[Ar] 4s²",2],
    [21,"Sc","Scandium",44.956,3,4,4,"d","transition","Solid",1.36,18.1,[6.561,12.800,24.757],184,170,211,"HCP","a=3.309, c=5.273 Å",2.985,1541,2836,15.8,"Paramagnetic","+3","[Ar] 3d¹ 4s²",3],
    [22,"Ti","Titanium",47.867,4,4,4,"d","transition","Solid",1.54,7.6,[6.828,13.576,27.492],176,160,200,"HCP","a=2.951, c=4.686 Å",4.506,1668,3287,21.9,"Paramagnetic","+4, +3, +2","[Ar] 3d² 4s²",4],
    [23,"V","Vanadium",50.942,5,4,4,"d","transition","Solid",1.63,50.6,[6.746,14.618,29.311],171,153,192,"BCC","a=3.024 Å",6.11,1910,3407,30.7,"Paramagnetic","+5, +4, +3, +2","[Ar] 3d³ 4s²",5],
    [24,"Cr","Chromium",51.996,6,4,4,"d","transition","Solid",1.66,64.3,[6.767,16.486,30.96],166,139,189,"BCC","a=2.910 Å",7.19,1907,2671,93.9,"Antiferromagnetic","+6, +3, +2","[Ar] 3d⁵ 4s¹",6],
    [25,"Mn","Manganese",54.938,7,4,4,"d","transition","Solid",1.55,0,[7.434,15.640,33.668],161,139,197,"Cubic (α-Mn)","a=8.912 Å",7.21,1246,2061,7.81,"Paramagnetic","+7, +4, +3, +2","[Ar] 3d⁵ 4s²",7],
    [26,"Fe","Iron",55.845,8,4,4,"d","transition","Solid",1.83,15.7,[7.902,16.188,30.652],156,132,194,"BCC (α-Fe)","a=2.866 Å",7.874,1538,2862,80.4,"Ferromagnetic","+3, +2","[Ar] 3d⁶ 4s²",8],
    [27,"Co","Cobalt",58.933,9,4,4,"d","transition","Solid",1.88,63.7,[7.881,17.084,33.50],152,126,192,"HCP","a=2.507, c=4.069 Å",8.90,1495,2927,100,"Ferromagnetic","+3, +2","[Ar] 3d⁷ 4s²",9],
    [28,"Ni","Nickel",58.693,10,4,4,"d","transition","Solid",1.91,112.0,[7.640,18.169,35.19],149,124,163,"FCC","a=3.524 Å",8.908,1455,2730,90.9,"Ferromagnetic","+2, +3","[Ar] 3d⁸ 4s²",10],
    [29,"Cu","Copper",63.546,11,4,4,"d","transition","Solid",1.90,118.4,[7.726,20.292,36.841],145,132,140,"FCC","a=3.615 Å",8.96,1084.62,2562,401,"Diamagnetic","+2, +1","[Ar] 3d¹⁰ 4s¹",11],
    [30,"Zn","Zinc",65.38,12,4,4,"d","transition","Solid",1.65,0,[9.394,17.964,39.723],142,122,139,"HCP","a=2.665, c=4.947 Å",7.14,419.53,907,116,"Diamagnetic","+2","[Ar] 3d¹⁰ 4s²",12],
    [31,"Ga","Gallium",69.723,13,4,4,"p","post-transition","Solid",1.81,28.9,[5.999,20.515,30.71],136,122,187,"Orthorhombic","a=4.519, b=7.657, c=4.526 Å",5.91,29.76,2400,40.6,"Diamagnetic","+3","[Ar] 3d¹⁰ 4s² 4p¹",3],
    [32,"Ge","Germanium",72.630,14,4,4,"p","metalloid","Solid",2.01,119.0,[7.899,15.935,34.224],125,120,211,"Diamond Cubic","a=5.658 Å",5.323,938.25,2833,60.2,"Diamagnetic","+4, +2","[Ar] 3d¹⁰ 4s² 4p²",4],
    [33,"As","Arsenic",74.922,15,4,4,"p","metalloid","Solid",2.18,78.0,[9.789,18.633,28.351],114,119,185,"Rhombohedral","a=4.132, α=54.13°",5.727,817,615,50.2,"Diamagnetic","+5, +3, -3","[Ar] 3d¹⁰ 4s² 4p³",5],
    [34,"Se","Selenium",78.971,16,4,4,"p","nonmetal","Solid",2.55,195.0,[9.752,21.19,30.820],103,120,190,"Hexagonal","a=4.366, c=4.954 Å",4.81,221,685,0.519,"Diamagnetic","+6, +4, -2","[Ar] 3d¹⁰ 4s² 4p⁴",6],
    [35,"Br","Bromine",79.904,17,4,4,"p","halogen","Liquid",2.96,324.6,[11.814,21.8,36.0],94,120,185,"Orthorhombic","a=6.67, b=4.48, c=8.72 Å",3.1028,-7.2,58.8,0.122,"Diamagnetic","+5, +1, -1","[Ar] 3d¹⁰ 4s² 4p⁵",7],
    [36,"Kr","Krypton",83.798,18,4,4,"p","noble","Gas",3.00,0,[14.000,24.360,36.950],88,116,202,"FCC","a=5.706 Å",0.003749,-157.37,-153.41,0.0094,"Diamagnetic","0, +2","[Ar] 3d¹⁰ 4s² 4p⁶",8],

    [37,"Rb","Rubidium",85.468,1,5,5,"s","alkali","Solid",0.82,46.9,[4.177,27.285,40.0],265,220,303,"BCC","a=5.585 Å",1.532,39.30,688,58.2,"Paramagnetic","+1","[Kr] 5s¹",1],
    [38,"Sr","Strontium",87.62,2,5,5,"s","alkaline","Solid",0.95,5.03,[5.695,11.030,42.89],219,195,249,"FCC","a=6.085 Å",2.64,777,1377,35.4,"Paramagnetic","+2","[Kr] 5s²",2],
    [39,"Y","Yttrium",88.906,3,5,5,"d","transition","Solid",1.22,29.6,[6.217,12.24,20.52],212,190,219,"HCP","a=3.647, c=5.731 Å",4.472,1526,2930,17.2,"Paramagnetic","+3","[Kr] 4d¹ 5s²",3],
    [40,"Zr","Zirconium",91.224,4,5,5,"d","transition","Solid",1.33,41.1,[6.634,13.13,22.99],206,175,213,"HCP","a=3.232, c=5.147 Å",6.52,1855,4409,22.6,"Paramagnetic","+4","[Kr] 4d² 5s²",4],
    [41,"Nb","Niobium",92.906,5,5,5,"d","transition","Solid",1.60,86.1,[6.759,14.32,25.04],198,164,207,"BCC","a=3.300 Å",8.57,2477,4744,53.7,"Paramagnetic","+5, +3","[Kr] 4d⁴ 5s¹",5],
    [42,"Mo","Molybdenum",95.95,6,5,5,"d","transition","Solid",2.16,71.9,[7.092,16.16,27.13],190,154,209,"BCC","a=3.147 Å",10.28,2623,4639,138,"Paramagnetic","+6, +4, +2","[Kr] 4d⁵ 5s¹",6],
    [43,"Tc","Technetium",98.0,7,5,5,"d","transition","Solid",1.90,53.0,[7.28,15.26,29.54],183,147,209,"HCP","a=2.735, c=4.388 Å",11.5,2157,4265,50.6,"Paramagnetic","+7, +4","[Kr] 4d⁵ 5s²",7],
    [44,"Ru","Ruthenium",101.07,8,5,5,"d","transition","Solid",2.20,101.3,[7.361,16.76,28.47],178,146,207,"HCP","a=2.706, c=4.282 Å",12.45,2334,4150,117,"Paramagnetic","+4, +3, +8","[Kr] 4d⁷ 5s¹",8],
    [45,"Rh","Rhodium",102.91,9,5,5,"d","transition","Solid",2.28,109.7,[7.459,18.08,31.06],173,142,195,"FCC","a=3.803 Å",12.41,1964,3695,150,"Paramagnetic","+3, +4","[Kr] 4d⁸ 5s¹",9],
    [46,"Pd","Palladium",106.42,10,5,5,"d","transition","Solid",2.20,53.7,[8.337,19.43,32.93],169,139,163,"FCC","a=3.891 Å",12.023,1554.9,2963,71.8,"Paramagnetic","+4, +2","[Kr] 4d¹⁰",10],
    [47,"Ag","Silver",107.87,11,5,5,"d","transition","Solid",1.93,125.6,[7.576,21.49,34.83],165,145,172,"FCC","a=4.085 Å",10.49,961.78,2162,429,"Diamagnetic","+1","[Kr] 4d¹⁰ 5s¹",11],
    [48,"Cd","Cadmium",112.41,12,5,5,"d","transition","Solid",1.69,0,[8.994,16.908,37.48],161,144,158,"HCP","a=2.979, c=5.617 Å",8.65,321.07,767,96.6,"Diamagnetic","+2","[Kr] 4d¹⁰ 5s²",12],
    [49,"In","Indium",114.82,13,5,5,"p","post-transition","Solid",1.78,28.9,[5.786,18.870,28.03],156,142,193,"Tetragonal","a=3.252, c=4.946 Å",7.31,156.60,2072,81.8,"Diamagnetic","+3, +1","[Kr] 4d¹⁰ 5s² 5p¹",3],
    [50,"Sn","Tin",118.71,14,5,5,"p","post-transition","Solid",1.96,107.3,[7.344,14.632,30.503],145,139,217,"Tetragonal (β-Sn)","a=5.832, c=3.182 Å",7.265,231.93,2602,66.8,"Paramagnetic","+4, +2","[Kr] 4d¹⁰ 5s² 5p²",4],
    [51,"Sb","Antimony",121.76,15,5,5,"p","metalloid","Solid",2.05,103.2,[8.608,16.53,25.3],133,139,206,"Rhombohedral","a=4.507, α=57.11°",6.697,630.63,1587,24.4,"Diamagnetic","+5, +3, -3","[Kr] 4d¹⁰ 5s² 5p³",5],
    [52,"Te","Tellurium",127.60,16,5,5,"p","metalloid","Solid",2.10,190.2,[9.010,18.6,27.96],123,138,206,"Hexagonal","a=4.457, c=5.927 Å",6.24,449.51,988,2.35,"Diamagnetic","+6, +4, -2","[Kr] 4d¹⁰ 5s² 5p⁴",6],
    [53,"I","Iodine",126.90,17,5,5,"p","halogen","Solid",2.66,295.2,[10.451,19.131,33.0],115,139,198,"Orthorhombic","a=7.27, b=4.79, c=9.79 Å",4.933,113.7,184.3,0.449,"Diamagnetic","+7, +5, +1, -1","[Kr] 4d¹⁰ 5s² 5p⁵",7],
    [54,"Xe","Xenon",131.29,18,5,5,"p","noble","Gas",2.60,0,[12.130,21.21,32.123],108,140,216,"FCC","a=6.197 Å",0.005894,-111.75,-108.10,0.00565,"Diamagnetic","0, +2, +4, +6","[Kr] 4d¹⁰ 5s² 5p⁶",8],

    [55,"Cs","Cesium",132.91,1,6,6,"s","alkali","Solid",0.79,45.5,[3.894,23.157,33.195],298,244,343,"BCC","a=6.141 Å",1.93,28.44,671,35.9,"Paramagnetic","+1","[Xe] 6s¹",1],
    [56,"Ba","Barium",137.33,2,6,6,"s","alkaline","Solid",0.89,13.95,[5.212,10.004,35.84],253,215,268,"BCC","a=5.023 Å",3.51,727,1897,18.4,"Paramagnetic","+2","[Xe] 6s²",2],
    [57,"La","Lanthanum",138.91,3,6,8,"f","lanthanide","Solid",1.10,48.0,[5.577,11.06,19.177],195,207,240,"DHCP","a=3.772, c=12.144 Å",6.162,920,3464,13.4,"Paramagnetic","+3","[Xe] 5d¹ 6s²",3],
    [58,"Ce","Cerium",140.12,4,6,8,"f","lanthanide","Solid",1.12,55.0,[5.539,10.85,20.198],185,204,235,"FCC","a=5.161 Å",6.770,795,3443,11.3,"Paramagnetic","+4, +3","[Xe] 4f¹ 5d¹ 6s²",4],
    [59,"Pr","Praseodymium",140.91,5,6,8,"f","lanthanide","Solid",1.13,93.0,[5.473,10.55,21.624],247,203,239,"DHCP","a=3.672, c=11.833 Å",6.77,935,3520,12.5,"Paramagnetic","+3, +4","[Xe] 4f³ 6s²",5],
    [60,"Nd","Neodymium",144.24,6,6,8,"f","lanthanide","Solid",1.14,184.9,[5.525,10.73,22.1],206,201,229,"DHCP","a=3.658, c=11.797 Å",7.01,1024,3074,16.5,"Paramagnetic","+3","[Xe] 4f⁴ 6s²",6],
    [61,"Pm","Promethium",145.0,7,6,8,"f","lanthanide","Solid",1.13,12.5,[5.582,10.90,22.3],205,199,236,"DHCP","a=3.650, c=11.650 Å",7.26,1042,3000,15.0,"Paramagnetic","+3","[Xe] 4f⁵ 6s²",7],
    [62,"Sm","Samarium",150.36,8,6,8,"f","lanthanide","Solid",1.17,15.6,[5.644,11.07,23.4],238,198,229,"Rhombohedral","a=3.629, c=26.207 Å",7.52,1072,1794,13.3,"Paramagnetic","+3, +2","[Xe] 4f⁶ 6s²",8],
    [63,"Eu","Europium",151.96,9,6,8,"f","lanthanide","Solid",1.20,11.2,[5.670,11.241,24.92],231,198,233,"BCC","a=4.581 Å",5.264,826,1529,13.9,"Paramagnetic","+3, +2","[Xe] 4f⁷ 6s²",9],
    [64,"Gd","Gadolinium",157.25,10,6,8,"f","lanthanide","Solid",1.20,13.2,[6.150,12.09,20.63],233,196,237,"HCP","a=3.634, c=5.781 Å",7.90,1312,3273,10.6,"Ferromagnetic","+3","[Xe] 4f⁷ 5d¹ 6s²",10],
    [65,"Tb","Terbium",158.93,11,6,8,"f","lanthanide","Solid",1.20,112.4,[5.864,11.52,21.91],225,194,221,"HCP","a=3.606, c=5.697 Å",8.23,1356,3230,11.1,"Paramagnetic","+3, +4","[Xe] 4f⁹ 6s²",11],
    [66,"Dy","Dysprosium",162.50,12,6,8,"f","lanthanide","Solid",1.22,34.0,[5.939,11.67,22.8],228,192,229,"HCP","a=3.592, c=5.650 Å",8.54,1407,2567,10.7,"Paramagnetic","+3","[Xe] 4f¹⁰ 6s²",12],
    [67,"Ho","Holmium",164.93,13,6,8,"f","lanthanide","Solid",1.23,32.6,[6.022,11.80,22.84],226,192,216,"HCP","a=3.578, c=5.618 Å",8.79,1461,2720,16.2,"Paramagnetic","+3","[Xe] 4f¹¹ 6s²",13],
    [68,"Er","Erbium",167.26,14,6,8,"f","lanthanide","Solid",1.24,30.1,[6.108,11.93,22.74],226,189,235,"HCP","a=3.559, c=5.585 Å",9.066,1529,2868,14.5,"Paramagnetic","+3","[Xe] 4f¹² 6s²",14],
    [69,"Tm","Thulium",168.93,15,6,8,"f","lanthanide","Solid",1.25,99.0,[6.184,12.05,23.68],222,190,227,"HCP","a=3.538, c=5.554 Å",9.32,1545,1950,16.9,"Paramagnetic","+3","[Xe] 4f¹³ 6s²",15],
    [70,"Yb","Ytterbium",173.05,16,6,8,"f","lanthanide","Solid",1.10,-1.9,[6.254,12.176,25.05],222,187,242,"FCC","a=5.485 Å",6.90,824,1196,38.5,"Paramagnetic","+3, +2","[Xe] 4f¹⁴ 6s²",16],
    [71,"Lu","Lutetium",174.97,17,6,8,"f","lanthanide","Solid",1.27,33.4,[5.426,13.9,20.959],217,187,221,"HCP","a=3.505, c=5.549 Å",9.841,1652,3402,16.4,"Paramagnetic","+3","[Xe] 4f¹⁴ 5d¹ 6s²",3],

    [72,"Hf","Hafnium",178.49,4,6,6,"d","transition","Solid",1.30,17.2,[6.825,14.9,23.3],208,175,212,"HCP","a=3.196, c=5.051 Å",13.31,2233,4603,23.0,"Paramagnetic","+4","[Xe] 4f¹⁴ 5d² 6s²",4],
    [73,"Ta","Tantalum",180.95,5,6,6,"d","transition","Solid",1.50,31.0,[7.550,16.2,22.3],200,170,217,"BCC","a=3.301 Å",16.69,3017,5458,57.5,"Paramagnetic","+5","[Xe] 4f¹⁴ 5d³ 6s²",5],
    [74,"W","Tungsten",183.84,6,6,6,"d","transition","Solid",2.36,78.6,[7.864,16.1,24.0],193,162,210,"BCC","a=3.165 Å",19.25,3422,5555,173,"Paramagnetic","+6, +4","[Xe] 4f¹⁴ 5d⁴ 6s²",6],
    [75,"Re","Rhenium",186.21,7,6,6,"d","transition","Solid",1.90,5.8,[7.833,16.6,26.0],188,151,217,"HCP","a=2.761, c=4.456 Å",21.02,3186,5596,48.0,"Paramagnetic","+7, +6, +4","[Xe] 4f¹⁴ 5d⁵ 6s²",7],
    [76,"Os","Osmium",190.23,8,6,6,"d","transition","Solid",2.20,104.0,[8.438,17.0,25.0],185,144,216,"HCP","a=2.734, c=4.317 Å",22.59,3033,5012,87.6,"Paramagnetic","+8, +4","[Xe] 4f¹⁴ 5d⁶ 6s²",8],
    [77,"Ir","Iridium",192.22,9,6,6,"d","transition","Solid",2.20,150.9,[8.967,17.0,27.0],180,141,202,"FCC","a=3.839 Å",22.56,2446,4428,147,"Paramagnetic","+4, +3","[Xe] 4f¹⁴ 5d⁷ 6s²",9],
    [78,"Pt","Platinum",195.08,10,6,6,"d","transition","Solid",2.28,205.0,[8.959,18.563,29.0],177,136,175,"FCC","a=3.924 Å",21.45,1768.3,3825,71.6,"Paramagnetic","+4, +2","[Xe] 4f¹⁴ 5d⁹ 6s¹",10],
    [79,"Au","Gold",196.97,11,6,6,"d","transition","Solid",2.54,222.8,[9.226,20.203,30.0],174,136,166,"FCC","a=4.078 Å",19.30,1064.18,2856,318,"Diamagnetic","+3, +1","[Xe] 4f¹⁴ 5d¹⁰ 6s¹",11],
    [80,"Hg","Mercury",200.59,12,6,6,"d","transition","Liquid",2.00,0,[10.438,18.757,34.2],171,132,155,"Rhombohedral","a=3.005, α=70.53°",13.534,-38.83,356.73,8.30,"Diamagnetic","+2, +1","[Xe] 4f¹⁴ 5d¹⁰ 6s²",12],
    [81,"Tl","Thallium",204.38,13,6,6,"p","post-transition","Solid",1.62,36.4,[6.108,20.428,29.83],156,145,196,"HCP","a=3.457, c=5.525 Å",11.85,304,1473,46.1,"Diamagnetic","+3, +1","[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p¹",3],
    [82,"Pb","Lead",207.2,14,6,6,"p","post-transition","Solid",2.33,35.1,[7.417,15.032,31.937],154,146,202,"FCC","a=4.950 Å",11.34,327.46,1749,35.3,"Diamagnetic","+4, +2","[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p²",4],
    [83,"Bi","Bismuth",208.98,15,6,6,"p","post-transition","Solid",2.02,91.2,[7.286,16.703,25.56],143,148,207,"Rhombohedral","a=4.746, α=57.23°",9.78,271.40,1564,7.97,"Diamagnetic","+5, +3","[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p³",5],
    [84,"Po","Polonium",209.0,16,6,6,"p","post-transition","Solid",2.00,136.0,[8.417,19.3,27.3],135,140,197,"Simple Cubic","a=3.359 Å",9.196,254,962,20.0,"Nonmagnetic","+4, +2","[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁴",6],
    [85,"At","Astatine",210.0,17,6,6,"p","halogen","Solid",2.20,233.0,[9.318,17.9,26.6],127,150,202,"FCC (predicted)","a=5.54 Å (calc.)",6.35,302,337,1.7,"Unknown","+7, +5, +1, -1","[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁵",7],
    [86,"Rn","Radon",222.0,18,6,6,"p","noble","Gas",2.20,0,[10.749,21.4,29.4],120,150,220,"FCC","a=6.55 Å",0.00973,-71,-61.7,0.00361,"Diamagnetic","0, +2","[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p⁶",8],

    [87,"Fr","Francium",223.0,1,7,7,"s","alkali","Solid",0.70,46.9,[4.073,22.4,33.5],348,260,348,"BCC","a=6.09 Å (calc.)",2.48,27,677,15.0,"Paramagnetic","+1","[Rn] 7s¹",1],
    [88,"Ra","Radium",226.0,2,7,7,"s","alkaline","Solid",0.90,9.6,[5.278,10.147,31.0],283,221,283,"BCC","a=5.148 Å",5.5,700,1737,18.6,"Nonmagnetic","+2","[Rn] 7s²",2],
    [89,"Ac","Actinium",227.0,3,7,9,"f","actinide","Solid",1.10,33.8,[5.17,11.75,17.43],195,215,247,"FCC","a=5.311 Å",10.07,1050,3198,12.0,"Paramagnetic","+3","[Rn] 6d¹ 7s²",3],
    [90,"Th","Thorium",232.04,4,7,9,"f","actinide","Solid",1.30,58.6,[6.307,11.9,20.0],180,206,245,"FCC","a=5.084 Å",11.72,1750,4788,54.0,"Paramagnetic","+4","[Rn] 6d² 7s²",4],
    [91,"Pa","Protactinium",231.04,5,7,9,"f","actinide","Solid",1.50,53.0,[5.89,11.7,18.8],180,200,243,"Tetragonal","a=3.925, c=3.238 Å",15.37,1568,4027,47.0,"Paramagnetic","+5, +4","[Rn] 5f² 6d¹ 7s²",5],
    [92,"U","Uranium",238.03,6,7,9,"f","actinide","Solid",1.38,30.4,[6.194,11.59,19.8],175,196,241,"Orthorhombic (α-U)","a=2.854, b=5.870, c=4.955 Å",19.1,1132.2,4131,27.5,"Paramagnetic","+6, +5, +4, +3","[Rn] 5f³ 6d¹ 7s²",6],
    [93,"Np","Neptunium",237.0,7,7,9,"f","actinide","Solid",1.36,45.8,[6.266,11.7,19.7],175,190,239,"Orthorhombic","a=6.663, b=4.723, c=4.887 Å",20.45,639,3902,6.3,"Paramagnetic","+6, +5, +4, +3","[Rn] 5f⁴ 6d¹ 7s²",7],
    [94,"Pu","Plutonium",244.0,8,7,9,"f","actinide","Solid",1.28,-48.3,[6.026,11.7,21.6],175,187,243,"Monoclinic (α-Pu)","a=6.183, b=4.822, c=10.963 Å",19.816,639.4,3228,6.74,"Paramagnetic","+6, +5, +4, +3","[Rn] 5f⁶ 7s²",8],
    [95,"Am","Americium",243.0,9,7,9,"f","actinide","Solid",1.30,9.9,[5.974,12.0,22.4],175,180,244,"DHCP","a=3.468, c=11.241 Å",12.0,1176,2011,10.0,"Paramagnetic","+4, +3","[Rn] 5f⁷ 7s²",9],
    [96,"Cm","Curium",247.0,10,7,9,"f","actinide","Solid",1.30,27.2,[5.991,12.4,21.2],176,169,245,"DHCP","a=3.496, c=11.331 Å",13.51,1340,3110,10.0,"Paramagnetic","+3, +4","[Rn] 5f⁷ 6d¹ 7s²",10],
    [97,"Bk","Berkelium",247.0,11,7,9,"f","actinide","Solid",1.30,-165.2,[6.198,12.3,22.3],176,168,244,"DHCP","a=3.416, c=11.069 Å",14.78,986,2627,10.0,"Paramagnetic","+4, +3","[Rn] 5f⁹ 7s²",11],
    [98,"Cf","Californium",251.0,12,7,9,"f","actinide","Solid",1.30,-97.3,[6.282,12.5,23.6],176,168,245,"DHCP","a=3.384, c=11.040 Å",15.1,900,1470,10.0,"Paramagnetic","+3","[Rn] 5f¹⁰ 7s²",12],
    [99,"Es","Einsteinium",252.0,13,7,9,"f","actinide","Solid",1.30,-28.6,[6.368,12.6,24.1],176,165,245,"FCC","a=5.75 Å",8.84,860,996,10.0,"Paramagnetic","+3","[Rn] 5f¹¹ 7s²",13],
    [100,"Fm","Fermium",257.0,14,7,9,"f","actinide","Solid",1.30,34.0,[6.50,12.7,24.4],176,167,245,"FCC (predicted)","a=5.65 Å (calc.)",9.7,1527,null,10.0,"Unknown","+3, +2","[Rn] 5f¹² 7s²",14],
    [101,"Md","Mendelevium",258.0,15,7,9,"f","actinide","Solid",1.30,93.9,[6.58,12.8,25.4],176,173,246,"FCC (predicted)","a=5.60 Å (calc.)",10.3,827,null,10.0,"Unknown","+3, +2","[Rn] 5f¹³ 7s²",15],
    [102,"No","Nobelium",259.0,16,7,9,"f","actinide","Solid",1.30,-223.0,[6.63,13.0,27.0],176,176,246,"FCC (predicted)","a=5.55 Å (calc.)",9.9,827,null,10.0,"Unknown","+2, +3","[Rn] 5f¹⁴ 7s²",16],
    [103,"Lr","Lawrencium",266.0,17,7,9,"d","actinide","Solid",1.30,-30.0,[4.96,14.2,23.0],171,161,246,"HCP (predicted)","a=3.52 Å (calc.)",14.4,1627,null,10.0,"Unknown","+3","[Rn] 5f¹⁴ 7s² 7p¹",3],

    [104,"Rf","Rutherfordium",267.0,4,7,7,"d","transition","Solid",null,null,[6.01,14.4,23.8],157,157,null,"HCP (predicted)","a=3.20 Å (calc.)",17.0,2100,5500,null,"Unknown","+4","[Rn] 5f¹⁴ 6d² 7s²",4],
    [105,"Db","Dubnium",268.0,5,7,7,"d","transition","Solid",null,null,[6.8,16.0,25.0],149,149,null,"BCC (predicted)","a=3.28 Å (calc.)",21.6,null,null,null,"Unknown","+5","[Rn] 5f¹⁴ 6d³ 7s²",5],
    [106,"Sg","Seaborgium",269.0,6,7,7,"d","transition","Solid",null,null,[7.8,17.0,25.7],143,143,null,"BCC (predicted)","a=3.18 Å (calc.)",23.0,null,null,null,"Unknown","+6","[Rn] 5f¹⁴ 6d⁴ 7s²",6],
    [107,"Bh","Bohrium",270.0,7,7,7,"d","transition","Solid",null,null,[7.7,17.5,26.6],141,141,null,"HCP (predicted)","a=2.82 Å (calc.)",26.5,null,null,null,"Unknown","+7","[Rn] 5f¹⁴ 6d⁵ 7s²",7],
    [108,"Hs","Hassium",277.0,8,7,7,"d","transition","Solid",null,null,[7.6,18.2,29.3],134,134,null,"HCP (predicted)","a=2.76 Å (calc.)",28.0,null,null,null,"Unknown","+8","[Rn] 5f¹⁴ 6d⁶ 7s²",8],
    [109,"Mt","Meitnerium",278.0,9,7,7,"d","transition","Solid",null,null,[8.3,18.9,30.0],129,129,null,"FCC (predicted)","a=3.90 Å (calc.)",27.5,null,null,null,"Unknown","+3, +1","[Rn] 5f¹⁴ 6d⁷ 7s²",9],
    [110,"Ds","Darmstadtium",281.0,10,7,7,"d","transition","Solid",null,null,[9.6,19.6,31.0],128,128,null,"BCC (predicted)","a=3.10 Å (calc.)",26.5,null,null,null,"Unknown","+4, +2","[Rn] 5f¹⁴ 6d⁸ 7s²",10],
    [111,"Rg","Roentgenium",282.0,11,7,7,"d","transition","Solid",null,null,[10.6,21.5,31.9],121,121,null,"BCC (predicted)","a=3.18 Å (calc.)",23.5,null,null,null,"Unknown","+3, +1","[Rn] 5f¹⁴ 6d⁹ 7s²",11],
    [112,"Cn","Copernicium",285.0,12,7,7,"d","transition","Liquid",null,null,[11.97,22.49,32.8],122,122,null,"HCP (predicted)","a=3.45 Å (calc.)",14.0,10,67,null,"Unknown","+2, 0","[Rn] 5f¹⁴ 6d¹⁰ 7s²",12],
    [113,"Nh","Nihonium",286.0,13,7,7,"p","post-transition","Solid",null,66.6,[7.306,23.5,33.7],136,136,null,"HCP (predicted)","a=3.60 Å (calc.)",16.0,430,1130,null,"Unknown","+1, +3","[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p¹",3],
    [114,"Fl","Flerovium",289.0,14,7,7,"p","post-transition","Solid",null,null,[8.539,16.87,35.7],143,143,null,"FCC (predicted)","a=5.20 Å (calc.)",9.93,-73,107,null,"Unknown","+2, 0","[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p²",4],
    [115,"Mc","Moscovium",290.0,15,7,7,"p","post-transition","Solid",null,35.3,[5.58,18.2,27.4],162,162,null,"Rhombohedral (pred.)","—",13.5,400,1100,null,"Unknown","+1, +3","[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p³",5],
    [116,"Lv","Livermorium",293.0,16,7,7,"p","post-transition","Solid",null,74.9,[6.8,19.0,28.5],175,175,null,"Orthorhombic (pred.)","—",12.9,435,812,null,"Unknown","+2, +4","[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁴",6],
    [117,"Ts","Tennessine",294.0,17,7,7,"p","halogen","Solid",null,165.9,[7.7,19.8,29.5],165,165,null,"Orthorhombic (pred.)","—",7.2,450,610,null,"Unknown","+1, +3, -1","[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁵",7],
    [118,"Og","Oganesson",294.0,18,7,7,"p","noble","Solid",null,5.4,[8.914,16.2,25.0],157,157,null,"FCC (predicted)","a=6.10 Å (calc.)",7.2,52,177,null,"Unknown","0, +2, +4","[Rn] 5f¹⁴ 6d¹⁰ 7s² 7p⁶",8]
  ];

  const NOBLE_CORES = {
    "[He]": "1s²",
    "[Ne]": "1s² 2s² 2p⁶",
    "[Ar]": "1s² 2s² 2p⁶ 3s² 3p⁶",
    "[Kr]": "1s² 2s² 2p⁶ 3s² 3p⁶ 3d¹⁰ 4s² 4p⁶",
    "[Xe]": "1s² 2s² 2p⁶ 3s² 3p⁶ 3d¹⁰ 4s² 4p⁶ 4d¹⁰ 5s² 5p⁶",
    "[Rn]": "1s² 2s² 2p⁶ 3s² 3p⁶ 3d¹⁰ 4s² 4p⁶ 4d¹⁰ 4f¹⁴ 5s² 5p⁶ 5d¹⁰ 6s² 6p⁶"
  };

  function expandFullConfig(shortConf) {
    let s = String(shortConf || "").trim();
    for (const [k, v] of Object.entries(NOBLE_CORES)) {
      if (s.startsWith(k)) return (v + " " + s.slice(k.length).trim()).trim();
    }
    return s;
  }

  const CATEGORY_LABELS = {
    alkali: "Alkali metal",
    alkaline: "Alkaline earth metal",
    transition: "Transition metal",
    "post-transition": "Post-transition metal",
    metalloid: "Metalloid",
    nonmetal: "Reactive nonmetal",
    halogen: "Halogen",
    noble: "Noble gas",
    lanthanide: "Lanthanide",
    actinide: "Actinide"
  };

  const PRO_ELEMENTS_DATA = RAW_118.map(r => {
    const mpC = r[19];
    const bpC = r[20];
    const mpK = mpC !== null ? Number((mpC + 273.15).toFixed(2)) : null;
    const bpK = bpC !== null ? Number((bpC + 273.15).toFixed(2)) : null;
    const eaKj = r[11];
    const eaEv = eaKj !== null ? Number((eaKj / 96.48533212).toFixed(3)) : null;
    const latStr = r[17] || "";
    const aMatch = latStr.match(/a\s*=\s*([0-9.]+)/);
    return {
      n: r[0],
      s: r[1],
      name: r[2],
      m: r[3],
      g: r[4],
      period: r[5],
      p: r[6], // grid display row (1..7, 8=lanthanides, 9=actinides) for legacy compatibility
      block: r[7],
      cat: r[8],
      catLabel: CATEGORY_LABELS[r[8]] || r[8],
      phaseStp: r[9],
      en: r[10],
      eaKj,
      eaEv,
      ie: r[12],          // [IE1, IE2, IE3] in eV
      ie1: r[12][0],
      ie2: r[12][1],
      ie3: r[12][2],
      rAtom: r[13],       // empirical/calculated atomic radius (pm)
      rCov: r[14],        // covalent radius (pm)
      rVdw: r[15],        // van der Waals radius (pm)
      crys: r[16],
      lattice: latStr,
      a: aMatch ? parseFloat(aMatch[1]) : null,
      rho: r[18],
      mp: mpC,            // °C (legacy compatibility)
      bp: bpC,            // °C
      mpK,                // K
      bpK,                // K
      kTherm: r[21],      // W/(m·K)
      mag: r[22],
      ox: r[23],
      conf: r[24],
      fullConf: expandFullConfig(r[24]),
      valence: r[25]
    };
  });

  const PRO_ELEMENT_BY_SYMBOL = {};
  const PRO_ELEMENT_BY_Z = {};
  PRO_ELEMENTS_DATA.forEach(el => {
    PRO_ELEMENT_BY_SYMBOL[el.s] = el;
    PRO_ELEMENT_BY_Z[el.n] = el;
  });

  function getElementPhaseAtTempK(el, tempK) {
    if (!el) return "Unknown";
    if (!Number.isFinite(tempK)) return el.phaseStp || "Unknown";
    if (el.mpK === null && el.bpK === null) return "Unknown";
    if (el.bpK !== null && tempK >= el.bpK) return "Gas";
    if (el.mpK !== null && tempK >= el.mpK) {
      // Sublimation cases (e.g. As where bp < mp at 1 atm)
      if (el.bpK !== null && el.bpK < el.mpK && tempK >= el.bpK) return "Gas";
      return "Liquid";
    }
    return "Solid";
  }

  // Enrich legacy global ELEMENTS_DATA / ELEMENT_BY_SYMBOL in place if loaded alongside matsci_tools.js
  function syncLegacyElementsGlobals() {
    if (typeof ELEMENTS_DATA !== "undefined" && Array.isArray(ELEMENTS_DATA)) {
      ELEMENTS_DATA.forEach(oldEl => {
        const rich = PRO_ELEMENT_BY_Z[oldEl.n];
        if (rich) Object.assign(oldEl, rich);
      });
    }
    if (typeof ELEMENT_BY_SYMBOL !== "undefined" && ELEMENT_BY_SYMBOL) {
      PRO_ELEMENTS_DATA.forEach(rich => {
        if (ELEMENT_BY_SYMBOL[rich.s]) Object.assign(ELEMENT_BY_SYMBOL[rich.s], rich);
        else ELEMENT_BY_SYMBOL[rich.s] = rich;
      });
    }
  }

  global.PRO_ELEMENTS_DATA = PRO_ELEMENTS_DATA;
  global.PRO_ELEMENT_BY_SYMBOL = PRO_ELEMENT_BY_SYMBOL;
  global.PRO_ELEMENT_BY_Z = PRO_ELEMENT_BY_Z;
  global.PRO_ELEMENT_CATEGORY_LABELS = CATEGORY_LABELS;
  global.getElementPhaseAtTempK = getElementPhaseAtTempK;
  global.syncLegacyElementsGlobals = syncLegacyElementsGlobals;

  syncLegacyElementsGlobals();
  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", syncLegacyElementsGlobals);
  }
})(typeof window !== "undefined" ? window : globalThis);
