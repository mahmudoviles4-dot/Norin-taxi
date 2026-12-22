import {
  CarDamageState,
  CargoType,
  DeliveryOrder,
  MapLocation,
  MissionProgress,
  ParkingLotDef,
  PhoneCallLog,
  PhoneMessage,
  PropertyDef,
  RegionNode,
  RoadSegment,
  SaveState,
  SpawnPoint,
  TaxiOrder,
} from './types';

/** Expanded world bounds (~6.4× larger area than original 910×600m world!) */
export const WORLD_BOUNDS = {
  x: 1150,
  z: 760,
};

/** Default undamaged vehicle state */
export function createDefaultDamage(): CarDamageState {
  return {
    front: 0,
    rear: 0,
    left: 0,
    right: 0,
    windshield: 0,
    engine: 0,
    scratches: 0,
    headlightLeftBroken: false,
    headlightRightBroken: false,
    taillightLeftBroken: false,
    taillightRightBroken: false,
  };
}

/**
 * Scaled geographically recognizable map of UZBEKISTAN (West = -X, East = +X, North = -Z, South = +Z)
 * Covers all 13 administrative units + 9 new towns/villages + spacious NORIN DISTRICT in Namangan!
 * Total drivable area: 2,300m × 1,520m (~3.5 km², 6.4× larger than before).
 */
export const UZBEKISTAN_REGIONS: RegionNode[] = [
  { id: 'karakalpakstan', name: "Qoraqalpog'iston", capital: 'Nukus', x: -940, z: -390, radius: 64, color: '#d4a373', landmark: 'desert' },
  { id: 'khorezm', name: 'Xorazm', capital: 'Urganch · Xiva', x: -800, z: -80, radius: 56, color: '#e9c46a', landmark: 'khiva' },
  { id: 'navoi', name: 'Navoiy', capital: 'Navoiy', x: -410, z: -60, radius: 52, color: '#b5a898', landmark: 'desert' },
  { id: 'bukhara', name: 'Buxoro', capital: 'Buxoro', x: -490, z: 275, radius: 60, color: '#d99b66', landmark: 'minaret' },
  { id: 'kashkadarya', name: 'Qashqadaryo', capital: 'Qarshi', x: -150, z: 485, radius: 52, color: '#c4a484', landmark: 'south' },
  { id: 'surkhandarya', name: 'Surxondaryo', capital: 'Termiz', x: 165, z: 605, radius: 52, color: '#a89f91', landmark: 'south' },
  { id: 'samarkand', name: 'Samarqand', capital: 'Samarqand', x: -45, z: 215, radius: 64, color: '#2a9d8f', landmark: 'registan' },
  { id: 'jizzakh', name: 'Jizzax', capital: 'Jizzax', x: 230, z: 55, radius: 48, color: '#8ab17d', landmark: 'valley' },
  { id: 'syrdarya', name: 'Sirdaryo', capital: 'Guliston', x: 365, z: -100, radius: 46, color: '#9ab973', landmark: 'valley' },
  { id: 'tashkent', name: 'Toshkent', capital: 'Toshkent', x: 495, z: -315, radius: 78, color: '#0ea5e9', landmark: 'chorsu' },
  { id: 'namangan', name: 'Namangan', capital: 'Namangan', x: 750, z: -265, radius: 56, color: '#38bdf8', landmark: 'valley' },
  { id: 'norin', name: 'Norin tumani', capital: 'Haqqulobod (Norin)', x: 880, z: -120, radius: 92, color: '#22c55e', landmark: 'norin' },
  { id: 'andijan', name: 'Andijon', capital: 'Andijon', x: 1015, z: -45, radius: 52, color: '#4ade80', landmark: 'valley' },
  { id: 'fergana', name: "Farg'ona", capital: "Farg'ona", x: 840, z: 120, radius: 56, color: '#10b981', landmark: 'valley' },
];

/** Extra towns & villages across the expanded map for richer driving, jobs, and scenery */
export interface VillageNode {
  id: string;
  name: string;
  regionId: string;
  x: number;
  z: number;
  hasFuel?: boolean;
  hasRepair?: boolean;
  farmCount?: number;
}

export const EXTRA_VILLAGES: VillageNode[] = [
  { id: 'vil_chust', name: 'Chust', regionId: 'namangan', x: 650, z: -275, hasFuel: true, farmCount: 2 },
  { id: 'vil_qoqon', name: "Qo'qon", regionId: 'fergana', x: 670, z: -20, hasFuel: true, hasRepair: true, farmCount: 2 },
  { id: 'vil_margilon', name: "Marg'ilon", regionId: 'fergana', x: 890, z: 62, farmCount: 2 },
  { id: 'vil_uchqorgon', name: "Uchqo'rg'on", regionId: 'namangan', x: 965, z: -210, hasFuel: true, farmCount: 3 },
  { id: 'vil_paxta', name: 'Paxtaqishloq', regionId: 'norin', x: 985, z: -120, farmCount: 4 },
  { id: 'vil_yangiyol', name: "Yangiyo'l", regionId: 'tashkent', x: 430, z: -205, hasFuel: true, farmCount: 2 },
  { id: 'vil_olmaliq', name: 'Olmaliq', regionId: 'tashkent', x: 565, z: -165, hasRepair: true, farmCount: 1 },
  { id: 'vil_gijduvon', name: "G'ijduvon", regionId: 'bukhara', x: -450, z: 110, hasFuel: true, farmCount: 2 },
  { id: 'vil_shahrisabz', name: 'Shahrisabz', regionId: 'kashkadarya', x: -10, z: 365, hasFuel: true, farmCount: 2 },
];

/** Key Norin District center & clean road spawn */
export const NORIN_CENTER = { x: 880, z: -120 };
export const NORIN_SPAWN = { x: 874, z: -120, yaw: Math.PI / 2 };

/** Designated open paved parking aprons (guaranteed clear of buildings & trees!) */
export const PARKING_LOTS: ParkingLotDef[] = [
  { id: 'lot_norin_garage', name: 'Norin Garage Apron', x: 880, z: -186, width: 22, depth: 12 },
  { id: 'lot_norin_school', name: '1-Maktab Parking', x: 840, z: -134, width: 20, depth: 12 },
  { id: 'lot_norin_bazaar', name: 'Norin Bozori Parking', x: 920, z: -134, width: 22, depth: 12 },
  { id: 'lot_norin_shop', name: 'Oziq-Ovqat Lot', x: 920, z: -80, width: 18, depth: 10 },
  { id: 'lot_norin_home', name: 'Mahalla Parking', x: 840, z: -4, width: 18, depth: 10 },
  { id: 'lot_tashkent_chorsu', name: 'Chorsu Parking', x: 495, z: -290, width: 28, depth: 14 },
  { id: 'lot_namangan', name: 'Namangan Parking', x: 750, z: -242, width: 22, depth: 12 },
  { id: 'lot_andijan', name: 'Andijon Parking', x: 1015, z: -22, width: 22, depth: 12 },
  { id: 'lot_fergana', name: "Farg'ona Parking", x: 840, z: 142, width: 22, depth: 12 },
  { id: 'lot_samarkand', name: 'Registon Parking', x: -45, z: 238, width: 28, depth: 14 },
  { id: 'lot_bukhara', name: 'Buxoro Parking', x: -490, z: 298, width: 24, depth: 12 },
  { id: 'lot_qoqon', name: "Qo'qon Parking", x: 670, z: 2, width: 20, depth: 12 },
  { id: 'lot_jizzakh', name: 'Jizzax Parking', x: 230, z: 75, width: 22, depth: 12 },
  { id: 'lot_syrdarya', name: 'Guliston Parking', x: 365, z: -80, width: 22, depth: 12 },
  { id: 'lot_khorezm', name: 'Xiva Parking', x: -800, z: -58, width: 22, depth: 12 },
  { id: 'lot_kashka', name: 'Qarshi Parking', x: -150, z: 505, width: 22, depth: 12 },
  { id: 'lot_surkhan', name: 'Termiz Parking', x: 165, z: 625, width: 22, depth: 12 },
  { id: 'lot_navoi', name: 'Navoiy Parking', x: -410, z: -40, width: 22, depth: 12 },
  { id: 'lot_kk', name: 'Nukus Parking', x: -940, z: -368, width: 22, depth: 12 },
  { id: 'lot_sam_fuel', name: 'AYOQSH Samarqand', x: -7, z: 228, width: 18, depth: 14 },
];

/** All POIs sit strictly on open roads or designated parking aprons! */
export const MAP_LOCATIONS: MapLocation[] = [
  // Norin District Detailed Locations (Namangan Region) — 4×4 grid x=[820,860,900,940], z=[-176,-120,-68,-16]
  { id: 'norin_home', name: 'Norin Home', uzName: 'Uy · Mahalla', regionId: 'norin', x: 840, z: -16, kind: 'norin_poi', description: 'Your starting courtyard home in Norin mahalla' },
  { id: 'norin_school', name: '1-Maktab', uzName: 'Norin 1-Maktab', regionId: 'norin', x: 840, z: -120, kind: 'norin_poi', description: 'Village school & tutorial pickup point' },
  { id: 'norin_bazaar', name: 'Norin Bozori', uzName: 'Norin Bozori', regionId: 'norin', x: 920, z: -120, kind: 'norin_poi', description: 'Main local market & shops' },
  { id: 'norin_busstop', name: 'Norin Bekat', uzName: 'Markaziy Bekat', regionId: 'norin', x: 880, z: -120, kind: 'norin_poi', description: 'Village bus stop for passengers' },
  { id: 'norin_shop', name: 'Oziq-Ovqat', uzName: 'Novvoyxona & Do‘kon', regionId: 'norin', x: 920, z: -68, kind: 'warehouse', serviceType: 'shop' },
  { id: 'norin_farm', name: 'Norin Fermer', uzName: 'Paxta & G‘alla Fermasi', regionId: 'norin', x: 940, z: -68, kind: 'norin_poi' },
  { id: 'norin_fuel', name: 'AYOQSH Norin', uzName: 'AYOQSH Norin', regionId: 'norin', x: 880, z: -16, kind: 'service', serviceType: 'fuel' },
  { id: 'norin_repair', name: 'Avto Servis Norin', uzName: 'Avto Servis', regionId: 'norin', x: 840, z: -68, kind: 'service', serviceType: 'repair' },
  { id: 'norin_wash', name: 'Avtomoyka Norin', uzName: 'Avtomoyka', regionId: 'norin', x: 920, z: -16, kind: 'service', serviceType: 'wash' },
  { id: 'norin_garage', name: 'Norin Garage', uzName: 'Avto Salon & Garage', regionId: 'norin', x: 880, z: -186, kind: 'service', serviceType: 'garage' },

  // Major Cities / Regional Centers (all on open plazas south of landmarks!)
  { id: 'city_tashkent', name: 'Toshkent · Chorsu', uzName: 'Chorsu Bozori', regionId: 'tashkent', x: 495, z: -290, kind: 'region' },
  { id: 'tash_fuel', name: 'AYOQSH Toshkent', uzName: 'AYOQSH Sebzor', regionId: 'tashkent', x: 446, z: -286, kind: 'service', serviceType: 'fuel' },
  { id: 'tash_garage', name: 'Toshkent Salon', uzName: 'Avto Salon Toshkent', regionId: 'tashkent', x: 546, z: -286, kind: 'service', serviceType: 'garage' },
  { id: 'tash_warehouse', name: 'Toshkent Ombor', uzName: 'Abu Saxiy Ombor', regionId: 'tashkent', x: 460, z: -315, kind: 'warehouse' },
  { id: 'tash_repair', name: 'Toshkent Servis', uzName: 'Avto Servis', regionId: 'tashkent', x: 546, z: -346, kind: 'service', serviceType: 'repair' },

  { id: 'city_namangan', name: 'Namangan', uzName: 'Namangan Markazi', regionId: 'namangan', x: 750, z: -242, kind: 'region' },
  { id: 'city_andijan', name: 'Andijon', uzName: 'Andijon Markazi', regionId: 'andijan', x: 1015, z: -22, kind: 'region' },
  { id: 'city_fergana', name: "Farg'ona", uzName: "Farg'ona Markazi", regionId: 'fergana', x: 840, z: 142, kind: 'region' },
  { id: 'city_syrdarya', name: 'Sirdaryo', uzName: 'Guliston', regionId: 'syrdarya', x: 365, z: -80, kind: 'region' },
  { id: 'city_jizzakh', name: 'Jizzax', uzName: 'Jizzax', regionId: 'jizzakh', x: 230, z: 75, kind: 'region' },
  { id: 'city_samarkand', name: 'Samarqand', uzName: 'Registon · Samarqand', regionId: 'samarkand', x: -45, z: 238, kind: 'region' },
  { id: 'sam_fuel', name: 'AYOQSH Samarqand', uzName: 'AYOQSH Registon', regionId: 'samarkand', x: -5, z: 232, kind: 'service', serviceType: 'fuel' },
  { id: 'city_kashka', name: 'Qashqadaryo', uzName: 'Qarshi', regionId: 'kashkadarya', x: -150, z: 505, kind: 'region' },
  { id: 'city_surkhan', name: 'Surxondaryo', uzName: 'Termiz', regionId: 'surkhandarya', x: 165, z: 625, kind: 'region' },
  { id: 'city_bukhara', name: 'Buxoro', uzName: 'Poi Kalon · Buxoro', regionId: 'bukhara', x: -490, z: 298, kind: 'region' },
  { id: 'city_navoi', name: 'Navoiy', uzName: 'Navoiy', regionId: 'navoi', x: -410, z: -40, kind: 'region' },
  { id: 'city_khorezm', name: 'Xorazm', uzName: 'Ichan Qal’a · Xiva', regionId: 'khorezm', x: -800, z: -58, kind: 'region' },
  { id: 'city_kk', name: "Qoraqalpog'iston", uzName: 'Nukus', regionId: 'karakalpakstan', x: -940, z: -368, kind: 'region' },

  // New towns / villages on the expanded map
  { id: 'vil_chust', name: 'Chust', uzName: 'Chust shahri', regionId: 'namangan', x: 650, z: -260, kind: 'norin_poi' },
  { id: 'vil_qoqon', name: "Qo'qon", uzName: "Qo'qon Markazi", regionId: 'fergana', x: 670, z: 2, kind: 'region' },
  { id: 'vil_margilon', name: "Marg'ilon", uzName: "Marg'ilon", regionId: 'fergana', x: 890, z: 80, kind: 'norin_poi' },
  { id: 'vil_uchqorgon', name: "Uchqo'rg'on", uzName: "Uchqo'rg'on", regionId: 'namangan', x: 965, z: -192, kind: 'norin_poi' },
  { id: 'vil_paxta', name: 'Paxtaqishloq', uzName: 'Paxtaqishloq', regionId: 'norin', x: 985, z: -102, kind: 'norin_poi' },
  { id: 'vil_yangiyol', name: "Yangiyo'l", uzName: "Yangiyo'l", regionId: 'tashkent', x: 430, z: -188, kind: 'norin_poi' },
  { id: 'vil_olmaliq', name: 'Olmaliq', uzName: 'Olmaliq', regionId: 'tashkent', x: 565, z: -148, kind: 'warehouse' },
  { id: 'vil_gijduvon', name: "G'ijduvon", uzName: "G'ijduvon", regionId: 'bukhara', x: -450, z: 128, kind: 'norin_poi' },
  { id: 'vil_shahrisabz', name: 'Shahrisabz', uzName: 'Shahrisabz', regionId: 'kashkadarya', x: -10, z: 382, kind: 'norin_poi' },
];

/** Pre-verified safe spawn points on open roads, parking aprons & garage bays */
export const SAFE_SPAWN_POINTS: SpawnPoint[] = [
  { id: 'sp_norin_main', x: 874, z: -120, yaw: Math.PI / 2, label: 'Norin Markazi', kind: 'road' },
  { id: 'sp_norin_garage', x: 880, z: -186, yaw: 0, label: 'Norin Garage', kind: 'garage' },
  { id: 'sp_norin_school', x: 840, z: -134, yaw: Math.PI / 2, label: '1-Maktab Parking', kind: 'parking' },
  { id: 'sp_norin_bazaar', x: 920, z: -134, yaw: -Math.PI / 2, label: 'Norin Bozori Parking', kind: 'parking' },
  { id: 'sp_norin_shop', x: 920, z: -80, yaw: 0, label: 'Oziq-Ovqat Lot', kind: 'parking' },
  { id: 'sp_norin_home', x: 840, z: -4, yaw: Math.PI / 2, label: 'Mahalla Parking', kind: 'parking' },
  { id: 'sp_norin_repair', x: 840, z: -68, yaw: Math.PI / 2, label: 'Avto Servis Norin', kind: 'service' },
  { id: 'sp_norin_fuel', x: 880, z: -16, yaw: Math.PI / 2, label: 'AYOQSH Norin', kind: 'service' },
  { id: 'sp_tashkent', x: 495, z: -290, yaw: Math.PI / 2, label: 'Chorsu Parking', kind: 'parking' },
  { id: 'sp_tashkent_garage', x: 546, z: -286, yaw: 0, label: 'Toshkent Salon', kind: 'garage' },
  { id: 'sp_namangan', x: 750, z: -242, yaw: Math.PI / 2, label: 'Namangan Markazi', kind: 'parking' },
  { id: 'sp_andijan', x: 1015, z: -22, yaw: -Math.PI / 2, label: 'Andijon Markazi', kind: 'parking' },
  { id: 'sp_fergana', x: 840, z: 142, yaw: 0, label: "Farg'ona Markazi", kind: 'parking' },
  { id: 'sp_qoqon', x: 670, z: 2, yaw: Math.PI / 2, label: "Qo'qon Parking", kind: 'parking' },
  { id: 'sp_samarkand', x: -45, z: 238, yaw: Math.PI / 2, label: 'Registon Parking', kind: 'parking' },
  { id: 'sp_bukhara', x: -490, z: 298, yaw: Math.PI / 2, label: 'Buxoro Parking', kind: 'parking' },
  { id: 'sp_jizzakh', x: 230, z: 75, yaw: Math.PI / 2, label: 'Jizzax', kind: 'road' },
  { id: 'sp_syrdarya', x: 365, z: -80, yaw: Math.PI / 2, label: 'Guliston', kind: 'road' },
  { id: 'sp_navoi', x: -410, z: -40, yaw: Math.PI / 2, label: 'Navoiy', kind: 'road' },
  { id: 'sp_khorezm', x: -800, z: -58, yaw: Math.PI / 2, label: 'Xiva', kind: 'road' },
  { id: 'sp_kk', x: -940, z: -368, yaw: Math.PI / 2, label: 'Nukus', kind: 'road' },
  { id: 'sp_kashka', x: -150, z: 505, yaw: Math.PI / 2, label: 'Qarshi', kind: 'road' },
  { id: 'sp_surkhan', x: 165, z: 625, yaw: -Math.PI / 2, label: 'Termiz', kind: 'road' },
];

export const PROPERTIES: PropertyDef[] = [
  { id: 'prop_norin_house', name: 'Norin Courtyard House', region: 'Norin · Namangan', x: 840, z: -16, priceUzs: 45_000_000, description: 'Renovated family home with shady grapevine yard & private driveway.' },
  { id: 'prop_namangan_garage', name: 'Namangan Taxi Depot', region: 'Namangan', x: 750, z: -242, priceUzs: 95_000_000, description: 'Private garage bay near Namangan center.' },
  { id: 'prop_tashkent_flat', name: 'Toshkent Chorsu Garage', region: 'Toshkent', x: 520, z: -290, priceUzs: 185_000_000, description: 'Prime capital city garage steps from Chorsu Bazaar.' },
  { id: 'prop_samarkand_villa', name: 'Samarqand Registon House', region: 'Samarqand', x: -72, z: 238, priceUzs: 160_000_000, description: 'Traditional courtyard house near Registon Square.' },
  { id: 'prop_bukhara_house', name: 'Buxoro Old-Town Home', region: 'Buxoro', x: -468, z: 298, priceUzs: 140_000_000, description: 'Historic brick courtyard home in central Bukhara.' },
];

/** Expansive highway network joining all 13 regions + 9 villages + clean 4×4 Norin street grid */
export const UZ_ROAD_SEGMENTS: RoadSegment[] = [
  // Fergana Valley Ring & Highways through Namangan, Norin, Chust, Qo'qon, Marg'ilon, Andijon, Uchqo'rg'on
  { x1: 495, z1: -315, x2: 650, z2: -275, width: 15, kind: 'highway' }, // Tashkent -> Chust (Qamchiq Pass!)
  { x1: 650, z1: -275, x2: 750, z2: -265, width: 15, kind: 'highway' }, // Chust -> Namangan
  { x1: 750, z1: -265, x2: 880, z2: -176, width: 14, kind: 'highway' }, // Namangan -> Norin North
  { x1: 750, z1: -265, x2: 965, z2: -210, width: 13, kind: 'highway' }, // Namangan -> Uchqo'rg'on
  { x1: 965, z1: -210, x2: 1015, z2: -45, width: 13, kind: 'highway' }, // Uchqo'rg'on -> Andijon
  { x1: 940, z1: -120, x2: 985, z2: -120, width: 12, kind: 'highway' }, // Norin -> Paxtaqishloq
  { x1: 985, z1: -120, x2: 1015, z2: -45, width: 13, kind: 'highway' }, // Paxtaqishloq -> Andijon
  { x1: 880, z1: -16, x2: 890, z2: 62, width: 14, kind: 'highway' },   // Norin -> Marg'ilon
  { x1: 890, z1: 62, x2: 840, z2: 120, width: 14, kind: 'highway' },   // Marg'ilon -> Fergana
  { x1: 1015, z1: -45, x2: 890, z2: 62, width: 13, kind: 'highway' },  // Andijon -> Marg'ilon
  { x1: 1015, z1: -45, x2: 840, z2: 120, width: 13, kind: 'highway' }, // Andijon -> Fergana
  { x1: 750, z1: -265, x2: 670, z2: -20, width: 13, kind: 'highway' }, // Namangan -> Qo'qon
  { x1: 670, z1: -20, x2: 840, z2: 120, width: 14, kind: 'highway' },  // Qo'qon -> Fergana
  { x1: 670, z1: -20, x2: 820, z2: -68, width: 12, kind: 'highway' },  // Qo'qon -> Norin West
  { x1: 650, z1: -275, x2: 565, z2: -165, width: 13, kind: 'highway' }, // Chust -> Olmaliq
  { x1: 565, z1: -165, x2: 670, z2: -20, width: 13, kind: 'highway' },  // Olmaliq -> Qo'qon

  // Tashkent Ring & M39 Main Spine: Tashkent -> Yangiyo'l -> Syrdarya -> Jizzakh -> Samarkand -> Shahrisabz -> Kashkadarya -> Surkhandarya
  { x1: 495, z1: -315, x2: 430, z2: -205, width: 16, kind: 'highway' },
  { x1: 495, z1: -315, x2: 565, z2: -165, width: 15, kind: 'highway' },
  { x1: 430, z1: -205, x2: 365, z2: -100, width: 16, kind: 'highway' },
  { x1: 365, z1: -100, x2: 230, z2: 55, width: 16, kind: 'highway' },
  { x1: 230, z1: 55, x2: -45, z2: 215, width: 16, kind: 'highway' },
  { x1: -45, z1: 215, x2: -10, z2: 365, width: 15, kind: 'highway' },
  { x1: -10, z1: 365, x2: -150, z2: 485, width: 15, kind: 'highway' },
  { x1: -45, z1: 215, x2: -150, z2: 485, width: 14, kind: 'highway' },
  { x1: -150, z1: 485, x2: 165, z2: 605, width: 15, kind: 'highway' },
  { x1: -10, z1: 365, x2: 165, z2: 605, width: 13, kind: 'highway' }, // Mountain scenic route

  // Silk Road West Highway: Samarkand -> G'ijduvon / Navoi -> Bukhara -> Khorezm -> Karakalpakstan
  { x1: -45, z1: 215, x2: -490, z2: 275, width: 15, kind: 'highway' },
  { x1: -45, z1: 215, x2: -410, z2: -60, width: 14, kind: 'highway' },
  { x1: -410, z1: -60, x2: -450, z2: 110, width: 14, kind: 'highway' },
  { x1: -450, z1: 110, x2: -490, z2: 275, width: 14, kind: 'highway' },
  { x1: -410, z1: -60, x2: -800, z2: -80, width: 14, kind: 'highway' },
  { x1: -800, z1: -80, x2: -940, z2: -390, width: 14, kind: 'highway' },
  { x1: -490, z1: 275, x2: -150, z2: 485, width: 13, kind: 'highway' },
  { x1: -490, z1: 275, x2: -800, z2: -80, width: 13, kind: 'highway' }, // Desert bypass

  // Tashkent City Boulevard Loop
  { x1: 438, z1: -286, x2: 556, z2: -286, width: 13, kind: 'city' },
  { x1: 438, z1: -346, x2: 556, z2: -346, width: 12, kind: 'city' },
  { x1: 446, z1: -350, x2: 446, z2: -280, width: 12, kind: 'city' },
  { x1: 546, z1: -350, x2: 546, z2: -280, width: 12, kind: 'city' },

  // Norin District Spacious 4×4 Internal Village Grid (x=[820,860,900,940], z=[-176,-120,-68,-16])
  { x1: 805, z1: -176, x2: 955, z2: -176, width: 11, kind: 'village' },
  { x1: 805, z1: -120, x2: 955, z2: -120, width: 12, kind: 'village' },
  { x1: 805, z1: -68, x2: 955, z2: -68, width: 11, kind: 'village' },
  { x1: 805, z1: -16, x2: 955, z2: -16, width: 11, kind: 'village' },
  { x1: 820, z1: -188, x2: 820, z2: -4, width: 11, kind: 'village' },
  { x1: 860, z1: -188, x2: 860, z2: -4, width: 11, kind: 'village' },
  { x1: 900, z1: -188, x2: 900, z2: -4, width: 11, kind: 'village' },
  { x1: 940, z1: -188, x2: 940, z2: -4, width: 11, kind: 'village' },
];

/** Fast geometric distance from point (x,z) to line segment */
export function distToSegment(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
}

/** Check if (x, z) lies on any road or designated parking apron (with optional clearance margin) */
export function isPointOnRoadOrLot(x: number, z: number, margin = 0): boolean {
  for (const s of UZ_ROAD_SEGMENTS) {
    if (distToSegment(x, z, s.x1, s.z1, s.x2, s.z2) <= s.width * 0.5 + margin) {
      return true;
    }
  }
  for (const lot of PARKING_LOTS) {
    if (
      Math.abs(x - lot.x) <= lot.width * 0.5 + margin &&
      Math.abs(z - lot.z) <= lot.depth * 0.5 + margin
    ) {
      return true;
    }
  }
  return false;
}

export const PASSENGER_NAMES = [
  'Sardor', 'Madina', 'Jamshid', 'Dilnoza', 'Azizbek', 'Sevara',
  'Bobur', 'Malika', 'Otabek', 'Shahzoda', 'Farrux', 'Gulnora',
  'Rustam', 'Kamola', 'Sherzod', 'Nargiza', 'Ulug‘bek', 'Zilola',
];

export const CARGO_CATALOG: Array<{ type: CargoType; label: string; basePay: number; timeBonus: number }> = [
  { type: 'food', label: 'Hot Osh & Somsa', basePay: 140_000, timeBonus: 70_000 },
  { type: 'groceries', label: 'Fresh Groceries', basePay: 180_000, timeBonus: 80_000 },
  { type: 'parcels', label: 'Express Parcels', basePay: 240_000, timeBonus: 110_000 },
  { type: 'electronics', label: 'Electronics Box', basePay: 360_000, timeBonus: 150_000 },
  { type: 'furniture', label: 'Mahalla Furniture', basePay: 480_000, timeBonus: 200_000 },
  { type: 'large', label: 'Large Trade Cargo', basePay: 650_000, timeBonus: 260_000 },
];

export function formatUzs(amount: number): string {
  return Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm";
}

export function getNearestRegion(x: number, z: number): RegionNode {
  let best = UZBEKISTAN_REGIONS[11]; // norin default
  let bestD = Infinity;
  for (const r of UZBEKISTAN_REGIONS) {
    const d = Math.hypot(x - r.x, z - r.z);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

export function getPlaceName(x: number, z: number): { district: string; region: string } {
  for (const loc of MAP_LOCATIONS) {
    if (Math.hypot(x - loc.x, z - loc.z) < 28) {
      const reg = UZBEKISTAN_REGIONS.find((r) => r.id === loc.regionId);
      return { district: loc.uzName, region: reg ? reg.name : 'Norin' };
    }
  }
  const r = getNearestRegion(x, z);
  return { district: r.capital, region: r.name };
}

export function makeTutorialTaxiOrder(): TaxiOrder {
  return {
    id: 'tut_norin_01',
    passengerName: 'Azizbek (Teacher)',
    pickupId: 'norin_school',
    pickupName: 'Norin 1-Maktab',
    pickupX: 840,
    pickupZ: -120,
    dropoffId: 'norin_bazaar',
    dropoffName: 'Norin Bozori',
    dropoffX: 920,
    dropoffZ: -120,
    distanceM: 80,
    fareUzs: 550_000,
    isTutorial: true,
    regionLabel: 'Norin · Namangan',
  };
}

let orderSeq = 1;

export function generateTaxiOrders(playerX: number, playerZ: number): TaxiOrder[] {
  const pool = MAP_LOCATIONS.filter((l) => l.kind === 'norin_poi' || l.kind === 'region');
  const orders: TaxiOrder[] = [];
  for (let i = 0; i < 4; i++) {
    // 2 local/nearby orders, 2 inter-city longer high-paying orders!
    const pick = i < 2
      ? pool.filter((l) => Math.hypot(l.x - playerX, l.z - playerZ) < 260)
      : pool;
    const candidates = pick.length >= 2 ? pick : pool;
    const a = candidates[Math.floor(Math.random() * candidates.length)];
    let b = pool[Math.floor(Math.random() * pool.length)];
    if (i < 2) {
      const near = candidates.filter((c) => c.id !== a.id);
      if (near.length > 0) b = near[Math.floor(Math.random() * near.length)];
    } else if (b.id === a.id) {
      b = pool[(pool.indexOf(a) + 3) % pool.length];
    }
    const dist = Math.round(Math.hypot(b.x - a.x, b.z - a.z));
    const fare = Math.max(95_000, Math.round((80_000 + dist * 2000) / 5000) * 5000);
    const reg = UZBEKISTAN_REGIONS.find((r) => r.id === b.regionId);
    orders.push({
      id: `tx_${orderSeq++}`,
      passengerName: PASSENGER_NAMES[Math.floor(Math.random() * PASSENGER_NAMES.length)],
      pickupId: a.id,
      pickupName: a.uzName,
      pickupX: a.x,
      pickupZ: a.z,
      dropoffId: b.id,
      dropoffName: b.uzName,
      dropoffX: b.x,
      dropoffZ: b.z,
      distanceM: dist,
      fareUzs: fare,
      regionLabel: reg?.name || 'Uzbekistan',
    });
  }
  return orders;
}

export function generateDeliveryOrders(playerX: number, playerZ: number): DeliveryOrder[] {
  const warehouses = MAP_LOCATIONS.filter(
    (l) => l.kind === 'warehouse' || l.id === 'norin_bazaar' || l.id === 'city_tashkent' || l.id === 'city_namangan'
  );
  const targets = MAP_LOCATIONS.filter((l) => l.kind === 'norin_poi' || l.kind === 'region');
  const orders: DeliveryOrder[] = [];

  for (let i = 0; i < 4; i++) {
    const cargo = CARGO_CATALOG[(i + Math.floor(Math.random() * CARGO_CATALOG.length)) % CARGO_CATALOG.length];
    const from = i === 0
      ? warehouses[0]
      : warehouses[Math.floor(Math.random() * warehouses.length)];
    let to = targets[Math.floor(Math.random() * targets.length)];
    if (to.id === from.id) to = targets[(targets.indexOf(to) + 2) % targets.length];
    const dist = Math.round(Math.hypot(to.x - from.x, to.z - from.z));
    const playerDist = Math.hypot(from.x - playerX, from.z - playerZ);
    const timeLimitSec = Math.max(60, Math.round(50 + (dist + playerDist * 0.2) * 0.72));
    orders.push({
      id: `dl_${orderSeq++}`,
      cargoType: cargo.type,
      cargoLabel: cargo.label,
      pickupName: from.uzName,
      pickupX: from.x,
      pickupZ: from.z,
      dropoffName: to.uzName,
      dropoffX: to.x,
      dropoffZ: to.z,
      distanceM: dist,
      timeLimitSec,
      payUzs: Math.round((cargo.basePay + dist * 1650) / 5000) * 5000,
      bonusUzs: Math.round(cargo.timeBonus / 5000) * 5000,
    });
  }
  return orders;
}

export function createInitialMissions(): MissionProgress[] {
  return [
    {
      id: 'm_tutorial',
      title: 'Welcome to Norin',
      description: 'Complete your first taxi ride from 1-Maktab to Norin Bozori.',
      rewardUzs: 2_000_000,
      progress: 0,
      goal: 1,
      completed: false,
      claimed: false,
    },
    {
      id: 'm_taxi_3',
      title: 'Local Taxi Driver',
      description: 'Complete 3 passenger taxi orders anywhere in Uzbekistan.',
      rewardUzs: 5_000_000,
      progress: 0,
      goal: 3,
      completed: false,
      claimed: false,
    },
    {
      id: 'm_delivery_2',
      title: 'Silk Road Courier',
      description: 'Complete 2 cargo delivery jobs.',
      rewardUzs: 4_500_000,
      progress: 0,
      goal: 2,
      completed: false,
      claimed: false,
    },
    {
      id: 'm_buy_car',
      title: 'Upgrade Your Fleet',
      description: 'Own 2 or more Uzbek vehicles in your garage.',
      rewardUzs: 8_000_000,
      progress: 1,
      goal: 2,
      completed: false,
      claimed: false,
    },
    {
      id: 'm_buy_house',
      title: 'Homeowner',
      description: 'Purchase any house or garage property.',
      rewardUzs: 10_000_000,
      progress: 0,
      goal: 1,
      completed: false,
      claimed: false,
    },
  ];
}

export function createInitialMessages(): PhoneMessage[] {
  return [
    {
      id: 'msg_welcome',
      sender: 'Norin Dispatch',
      text: 'Assalomu alaykum! Welcome to expanded Norin District, Namangan. Open Taxi app to accept your first ride from 1-Maktab to Norin Bozori!',
      time: '09:00',
      unread: true,
    },
    {
      id: 'msg_mechanic',
      sender: 'Avto Servis Norin',
      text: 'Drive carefully! Crashes now visibly damage bumpers, hood, doors, lights & windshield. Visit Avto Servis or Garage anytime to repair.',
      time: '09:01',
      unread: false,
    },
  ];
}

export function createInitialCalls(): PhoneCallLog[] {
  return [
    {
      id: 'call_1',
      caller: 'Norin Dispatch',
      subtitle: 'Tutorial Taxi Briefing',
      time: '09:00',
      type: 'incoming',
    },
    {
      id: 'call_2',
      caller: 'Azizbek (Teacher)',
      subtitle: 'Waiting at 1-Maktab',
      time: '09:02',
      type: 'missed',
    },
  ];
}

export function createDefaultControlSettings() {
  return {
    scheme: 'wheel' as const,
    gyroSensitivity: 1.35,
    steerSensitivity: 1.0,
    wheelSize: 1.0,
    buttonSize: 1.0,
    opacity: 0.9,
    offsets: {
      steer: { x: 0, y: 0 },
      pedals: { x: 0, y: 0 },
      actions: { x: 0, y: 0 },
      walkPad: { x: 0, y: 0 },
    },
  };
}

export function createDefaultSave(): SaveState {
  const num = Math.floor(10 + Math.random() * 89);
  return {
    playerName: `Haydovchi ${num}`,
    moneyUzs: 15_000_000,
    rating: 4.8,
    ratingCount: 5,
    taxiCompleted: 0,
    deliveriesCompleted: 0,
    tutorialDone: false,
    selectedCarId: 'nexia2',
    ownedCars: ['nexia2'],
    carPaints: { nexia2: 'white' },
    carPlates: { nexia2: { region: '50', series: 'N 701 AA' } },
    carUpgrades: {},
    ownedProperties: [],
    transmission: 'auto',
    controlScheme: 'wheel',
    controlSettings: createDefaultControlSettings(),
    graphicsQuality: 'high',
    odometerKm: 0,
    messages: createInitialMessages(),
    calls: createInitialCalls(),
    transactions: [
      { id: 'tx_init', label: 'Starting Capital (Norin)', amountUzs: 15_000_000, time: '09:00' },
    ],
    missions: createInitialMissions(),
  };
}

export function getNowClockStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
