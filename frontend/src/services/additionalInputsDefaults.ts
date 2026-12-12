/**
 * additionalInputsDefaults.ts
 *
 * Default values and live calculation helpers for Additional Inputs tabs
 * mirroring OsdagBridge-Core defaults (defaults.py) and IRC 6 specifications.
 */

export interface CombinationTableRow {
  sNo: number;
  loadCase: string;
  factor: string;
}

export interface CustomCombination {
  id: string;
  name: string;
  limitState?: string;
  expr: string;
  rows?: CombinationTableRow[];
}

export const ADDITIONAL_INPUTS_DEFAULTS: Record<string, any> = {
  // ── Tab 3: Loading ──────────────────────────────────────────────────────────
  // Permanent Load
  'loading.permanent_load.dead_load.self_weight_factor': '1.00',

  // Live Load — IRC Vehicles (all checked by default per Core defaults)
  'loading.live_load.irc.class_a': true,
  'loading.live_load.irc.70r_wheeled': true,
  'loading.live_load.irc.70r_tracked': true,
  'loading.live_load.irc.aa_wheeled': true,
  'loading.live_load.irc.aa_tracked': true,
  'loading.live_load.irc.class_sv': true,
  'loading.live_load.irc.70r_bogie': true,
  'loading.live_load.irc.class_fatigue': true,

  // Braking Load
  'bl_irc_class_sv': true,
  'loading.live_load.eccentricity': '1.2',

  // Footpath Pressure
  'loading.live_load.footpath_pressure.mode': 'As per IRC 6',
  'loading.live_load.footpath_pressure.value': '',
  'loading.live_load.footpath_pressure': 'As per IRC 6',

  // Seismic Load
  'loading.seismic_load.seismic_zone': 'Zone III',
  'loading.seismic_load.importance_factor': '1.0',
  'loading.seismic_load.soil_type': 'Type I – Rocky or Hard',
  'loading.seismic_load.time_period': '0.5',
  'loading.seismic_load.damping': '2',
  'loading.seismic_load.response_reduction_factor': '1',
  'loading.seismic_load.dead_load.mode': 'Automatic',
  'loading.seismic_load.dead_load.value': '',
  'loading.seismic_load.dead_load': 'Automatic',
  'loading.seismic_load.live_load.mode': 'Automatic',
  'loading.seismic_load.live_load.value': '',
  'loading.seismic_load.live_load': 'Automatic',
  'loading.seismic_load.computed.zone_factor': '0.16',
  'loading.seismic_load.computed.spectral_coeff': '2.39',
  'loading.seismic_load.computed.horizontal_coeff': '0.1912',
  'loading.seismic_load.computed.vertical_coeff': '0.1275',

  // Wind Load
  'loading.wind_load.basic_wind_speed': '39',
  'loading.wind_load.avg_exposed_height': '10',
  'loading.wind_load.terrain_type': 'Plain Terrain',
  'loading.wind_load.site_topography': 'Flat',
  'loading.wind_load.gust_factor.mode': 'As per IRC 6',
  'loading.wind_load.gust_factor.value': '',
  'loading.wind_load.gust_factor': 'As per IRC 6',
  'loading.wind_load.drag_coeff.mode': 'As per IRC 6',
  'loading.wind_load.drag_coeff.value': '',
  'loading.wind_load.drag_coeff': 'As per IRC 6',
  'loading.wind_load.drag_coeff_ll.mode': 'As per IRC 6',
  'loading.wind_load.drag_coeff_ll.value': '',
  'loading.wind_load.drag_coeff_ll': 'As per IRC 6',
  'loading.wind_load.lift_coeff.mode': 'As per IRC 6',
  'loading.wind_load.lift_coeff.value': '',
  'loading.wind_load.lift_coeff': 'As per IRC 6',
  'loading.wind_load.super_area_elev.mode': 'Automatic',
  'loading.wind_load.super_area_elev.value': '',
  'loading.wind_load.super_area_elev': 'Automatic',
  'loading.wind_load.super_area_plain.mode': 'Automatic',
  'loading.wind_load.super_area_plain.value': '',
  'loading.wind_load.super_area_plain': 'Automatic',
  'loading.wind_load.exposed_frontal_area.mode': 'Automatic',
  'loading.wind_load.exposed_frontal_area.value': '',
  'loading.wind_load.exposed_frontal_area': 'Automatic',
  'loading.wind_load.wind_ecc_deck.mode': 'As per IRC 6',
  'loading.wind_load.wind_ecc_deck.value': '',
  'loading.wind_load.wind_ecc_deck': 'As per IRC 6',
  'loading.wind_load.wind_ll_ecc.mode': 'As per IRC 6',
  'loading.wind_load.wind_ll_ecc.value': '',
  'loading.wind_load.wind_ll_ecc': 'As per IRC 6',
  'loading.wind_load.computed.hourly_mean_wind': '39.00',
  'loading.wind_load.computed.hourly_wind_pressure': '912.60',

  // Temperature Load
  'loading.temperature_load.highest_max_temp': '45',
  'loading.temperature_load.lowest_min_temp': '-5',
  'loading.temperature_load.thermal_coeff_steel': '11.7',
  'loading.temperature_load.thermal_coeff_rcc': '11.7',
  'loading.temperature_load.computed.bridge_temp_min': '-0.40',
  'loading.temperature_load.computed.bridge_temp_max': '47.80',
  'loading.temperature_load.computed.temp_rise': '24.10',
  'loading.temperature_load.computed.temp_fall': '24.10',

  // Load Combinations
  'loading.load_combination.combinations': [],

  // ── Tab 4: Analysis/Design Options ──────────────────────────────────────────
  'design_options.construction.stage': 'Yes',
  'design_options.deck.reinforcement_material': 'Fe 500',
  'design_options.deck.rebar_lower_bound': '12',
  'design_options.deck.rebar_upper_bound': '25',
  'design_options.deck.top_clear_cover': '50',
  'design_options.deck.bottom_clear_cover': '50',
  'design_options.deck.side_clear_cover': '50',
  'design_options.shear_studs.yield_strength': '385',
  'design_options.shear_studs.ultimate_strength': '495',
  'design_options.shear_studs.diameter': '20',
  'design_options.shear_studs.height': '100',
  'design_options.shear_studs.count': '2',
  'design_options.shear_studs.transverse_spacing': '100',

  // ── Tab 5: Design Options (Cont.) ───────────────────────────────────────────
  'design_options_cont.partial_factor.concrete_basic.gamma_c_basic': '1.50',
  'design_options_cont.partial_factor.concrete_accidental.gamma_c_accidental': '1.20',
  'design_options_cont.partial_factor.yielding_and_buckling.gamma_m0': '1.10',
  'design_options_cont.partial_factor.ultimate_stress.gamma_m1': '1.25',
  'design_options_cont.partial_factor.reinforcing_steel.gamma_s': '1.15',
  'design_options_cont.partial_factor.shear_connectors.gamma_v': '1.25',
  'design_options_cont.partial_factor.fatigue_load.gamma_flt': '1.00',
  'design_options_cont.partial_factor.fatigue_strength.gamma_mf': '1.35',
  'design_options_cont.fatigue.load_cycles': '2000000',
  'design_options_cont.camber.mode': 'Default',
  'design_options_cont.camber.value': '',
  'design_options_cont.camber': 'Default',
  'design_options_cont.uls.bending_resistance': true,
  'design_options_cont.uls.vertical_shear': true,
  'design_options_cont.uls.lateral_torsional_buckling': true,
  'design_options_cont.uls.transverse_force': true,
  'design_options_cont.uls.longitudinal_shear': true,
  'design_options_cont.uls.fatigue': true,
  'design_options_cont.sls.stress_limitation': true,
  'design_options_cont.sls.longitudinal_shear': true,
  'design_options_cont.sls.deflection_control': true,
  'design_options_cont.sls.crack_width': true,
};

/**
 * Standard IRC 6 ULS and SLS Load Combinations (Table B.1)
 */
export const IRC6_STANDARD_COMBINATIONS = [
  { id: 'Basic_1', name: 'Basic_1', expr: '1.35DL + 1.75DW + 1.5LL + 0.9WL + 0.9TL' },
  { id: 'Basic_2', name: 'Basic_2', expr: '1.0DL + 1.0DW + 1.5LL + 0.9WL + 0.9TL' },
  { id: 'Basic_3', name: 'Basic_3', expr: '1.35DL + 1.75DW + 1.15LL + 1.5WL + 0.9TL' },
  { id: 'Basic_4', name: 'Basic_4', expr: '1.0DL + 1.0DW + 1.15LL + 1.5WL + 0.9TL' },
  { id: 'Basic_5', name: 'Basic_5', expr: '1.35DL + 1.75DW + 1.15LL + 0.9WL + 1.5TL' },
  { id: 'Basic_6', name: 'Basic_6', expr: '1.0DL + 1.0DW + 1.15LL + 0.9WL + 1.5TL' },
  { id: 'Accidental_1', name: 'Accidental_1', expr: '1.0DL + 1.0DW + 0.75LL + 0.5TL + 1.0VC' },
  { id: 'Accidental_2', name: 'Accidental_2', expr: '1.0DL + 1.0DW + 0.75LL + 0.5TL + 1.0BI' },
  { id: 'Accidental_3', name: 'Accidental_3', expr: '1.0DL + 1.0DW + 0.75LL + 0.5TL + 1.0FB' },
  { id: 'Seismic_1', name: 'Seismic_1', expr: '1.35DL + 1.75DW + 0.2LL + 0.5TL + 1.5EL' },
  { id: 'Seismic_2', name: 'Seismic_2', expr: '1.0DL + 1.0DW + 0.2LL + 0.5TL + 1.5EL' },
  { id: 'Seismic_3', name: 'Seismic_3', expr: '1.35DL + 1.75DW + 0.2LL + 0.5TL + 0.75EL' },
  { id: 'Seismic_4', name: 'Seismic_4', expr: '1.0DL + 1.0DW + 0.2LL + 0.5TL + 0.75EL' },
  { id: 'Rare_1', name: 'Rare_1', expr: '1.0DL + 1.2DW + 1.0LL + 0.6WL + 0.6TL' },
  { id: 'Rare_2', name: 'Rare_2', expr: '1.0DL + 1.0DW + 1.0LL + 0.6WL + 0.6TL' },
  { id: 'Rare_3', name: 'Rare_3', expr: '1.0DL + 1.2DW + 0.75LL + 1.0WL + 0.6TL' },
  { id: 'Rare_4', name: 'Rare_4', expr: '1.0DL + 1.0DW + 0.75LL + 1.0WL + 0.6TL' },
  { id: 'Rare_5', name: 'Rare_5', expr: '1.0DL + 1.2DW + 0.75LL + 0.6WL + 1.0TL' },
  { id: 'Rare_6', name: 'Rare_6', expr: '1.0DL + 1.0DW + 0.75LL + 0.6WL + 1.0TL' },
  { id: 'Frequent_1', name: 'Frequent_1', expr: '1.0DL + 1.2DW + 0.75LL + 0.5WL + 0.5TL' },
  { id: 'Frequent_2', name: 'Frequent_2', expr: '1.0DL + 1.0DW + 0.75LL + 0.5WL + 0.5TL' },
  { id: 'Frequent_3', name: 'Frequent_3', expr: '1.0DL + 1.2DW + 0.2LL + 0.6WL + 0.5TL' },
  { id: 'Frequent_4', name: 'Frequent_4', expr: '1.0DL + 1.0DW + 0.2LL + 0.6WL + 0.5TL' },
  { id: 'Frequent_5', name: 'Frequent_5', expr: '1.0DL + 1.2DW + 0.2LL + 0.5WL + 0.6TL' },
  { id: 'Frequent_6', name: 'Frequent_6', expr: '1.0DL + 1.0DW + 0.2LL + 0.5WL + 0.6TL' },
  { id: 'Quasi-Permanent_1', name: 'Quasi-Permanent_1', expr: '1.0DL + 1.2DW + 0.5TL' },
  { id: 'Quasi-Permanent_2', name: 'Quasi-Permanent_2', expr: '1.0DL + 1.0DW + 0.5TL' },
];

/**
 * Live computations matching Desktop & IRC 6
 */
export function computeSeismicValues(values: Record<string, any>): Record<string, string> {
  const zoneStr = String(values['loading.seismic_load.seismic_zone'] || 'Zone III').trim();
  const soilStr = String(values['loading.seismic_load.soil_type'] || 'Type I – Rocky or Hard');
  const period = parseFloat(values['loading.seismic_load.time_period']) || 0.5;
  const damping = parseFloat(values['loading.seismic_load.damping']) || 2.0;
  const I = parseFloat(values['loading.seismic_load.importance_factor']) || 1.0;
  const R = parseFloat(values['loading.seismic_load.response_reduction_factor']) || 1.0;

  // Zone Factor Z
  let Z = 0.16;
  if (zoneStr.includes('V') && !zoneStr.includes('IV')) Z = 0.36;
  else if (zoneStr.includes('IV')) Z = 0.24;
  else if (zoneStr.includes('III')) Z = 0.16;
  else if (zoneStr.includes('II')) Z = 0.10;
  else if (zoneStr.includes('I')) Z = 0.08;

  // Sa/g per IRC 6 Cl. 218.5
  let sa_g = 2.5;
  if (soilStr.includes('Type I')) {
    sa_g = period <= 0.1 ? 1 + 15 * period : period <= 0.4 ? 2.5 : 1.0 / period;
  } else if (soilStr.includes('Type II')) {
    sa_g = period <= 0.1 ? 1 + 15 * period : period <= 0.55 ? 2.5 : 1.36 / period;
  } else {
    // Type III
    sa_g = period <= 0.1 ? 1 + 15 * period : period <= 0.67 ? 2.5 : 1.67 / period;
  }

  // Damping correction factor
  const dampingFactor = Math.sqrt(10 / (5 + damping));
  const spectralCoeff = sa_g * dampingFactor;

  // Ah = (Z / 2) * (I / R) * (Sa / g) * dampingFactor
  const Ah = (Z / 2) * (I / R) * spectralCoeff;
  const Av = (2 / 3) * Ah;

  return {
    'loading.seismic_load.computed.zone_factor': Z.toFixed(2),
    'loading.seismic_load.computed.spectral_coeff': spectralCoeff.toFixed(2),
    'loading.seismic_load.computed.horizontal_coeff': Ah.toFixed(4),
    'loading.seismic_load.computed.vertical_coeff': Av.toFixed(4),
  };
}

export function computeWindValues(values: Record<string, any>): Record<string, string> {
  const vb = parseFloat(values['loading.wind_load.basic_wind_speed']) || 39.0;
  const h = Math.max(1, parseFloat(values['loading.wind_load.avg_exposed_height']) || 10.0);
  const terrainStr = String(values['loading.wind_load.terrain_type'] || 'Plain Terrain');

  // k2 factor from IRC 6 Table 12
  const k2 = terrainStr.includes('Obstruction')
    ? 0.88 * Math.pow(h / 10, 0.2)
    : Math.pow(h / 10, 0.14);

  const vz = vb * k2;
  const pz = 0.6 * vz * vz;

  return {
    'loading.wind_load.computed.hourly_mean_wind': vz.toFixed(2),
    'loading.wind_load.computed.hourly_wind_pressure': pz.toFixed(2),
  };
}

export function computeTemperatureValues(values: Record<string, any>): Record<string, string> {
  const tMax = parseFloat(values['loading.temperature_load.highest_max_temp']) || 45.0;
  const tMin = parseFloat(values['loading.temperature_load.lowest_min_temp']) || -5.0;

  // Metallic effective bridge temperature per IRC 6 Cl. 215.2
  const ebtMax = tMax + 2.8;
  const ebtMin = tMin + 4.6;
  const meanTemp = (ebtMax + ebtMin) / 2.0;
  const rise = ebtMax - meanTemp;
  const fall = meanTemp - ebtMin;

  return {
    'loading.temperature_load.computed.bridge_temp_min': ebtMin.toFixed(2),
    'loading.temperature_load.computed.bridge_temp_max': ebtMax.toFixed(2),
    'loading.temperature_load.computed.temp_rise': rise.toFixed(2),
    'loading.temperature_load.computed.temp_fall': fall.toFixed(2),
  };
}
