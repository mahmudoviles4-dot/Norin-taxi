export type CarId =
  | 'damas'
  | 'cobalt'
  | 'gentra'
  | 'nexia2'
  | 'nexia3'
  | 'spark'
  | 'matiz'
  | 'onix'
  | 'malibu'
  | 'tracker'
  | 'captiva'
  | 'epica'
  | 'tico';

export type TransmissionMode = 'auto' | 'manual';
export type CameraMode = 'chase' | 'close' | 'cockpit' | 'orbit';
export type TimeOfDay = 'sunrise' | 'day' | 'sunset' | 'night';
export type WeatherMode = 'clear' | 'rain' | 'fog';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type GameMode = 'title' | 'playing' | 'garage' | 'paused';
export type IndicatorState = 'off' | 'left' | 'right' | 'hazard';
export type ControlScheme = 'wheel' | 'buttons' | 'gyro';

export interface ControlOffset {
  x: number;
  y: number;
}

export interface ControlSettings {
  scheme: ControlScheme;
  gyroSensitivity: number; // 0.5..2.5
  steerSensitivity: number; // 0.5..2.0
  wheelSize: number; // 0.7..1.4
  buttonSize: number; // 0.75..1.35
  opacity: number; // 0.35..1.0
  offsets: {
    steer: ControlOffset;
    pedals: ControlOffset;
    actions: ControlOffset;
    walkPad: ControlOffset;
  };
}

export type BodyStyle = 'van' | 'sedan' | 'hatch' | 'suv' | 'kei';
export type HeadlightStyle =
  | 'damas_rect'
  | 'cobalt_bulb'
  | 'gentra_almond'
  | 'nexia2_trap'
  | 'nexia3_swept'
  | 'spark_sharp'
  | 'matiz_round'
  | 'onix_slim'
  | 'malibu_razor'
  | 'tracker_split'
  | 'captiva_tall'
  | 'epica_wide'
  | 'tico_box';

export type GrilleStyle =
  | 'split_bowtie'
  | 'chrome_bar'
  | 'slim_hex'
  | 'classic_slot'
  | 'wide_mesh'
  | 'van_flat'
  | 'suv_twin';

export type BrandBadge = 'chevrolet' | 'daewoo';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  year: string;
  bodyStyle: BodyStyle;
  brand: BrandBadge;
  length: number;
  width: number;
  bodyHeight: number;
  groundClearance: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelBase: number;
  frontOverhang: number;
  trackWidth: number;
  sideProfile: Array<[number, number]>;
  cabinRange: [number, number];
  beltLineY: number;
  hoodSlopeZ: number;
  roofBackZ: number;
  headlightStyle: HeadlightStyle;
  grilleStyle: GrilleStyle;
  hasRoofRails?: boolean;
  hasCladding?: boolean;
  hasRearSpoiler?: boolean;
  dualExhaust?: boolean;
  hasRearWiper?: boolean;
  hasSlidingDoorSeam?: boolean;
  engineLabel: string;
  horsepower: number;
  torqueNm: number;
  topSpeedKmh: number;
  accelForce: number;
  massKg: number;
  grip: number;
  brakeForce: number;
  redlineRpm: number;
  idleRpm: number;
  gearRatios: number[];
  finalDrive: number;
  cylinders: 3 | 4 | 6;
  turbo?: boolean;
  basePitchHz: number;
  hornFreqs: [number, number];
  defaultPaint: string;
  cockpitOffset: [number, number, number];
  defaultPlate: PlateConfig;
  description: string;
  priceUzs: number;
  cargoCapacity: number;
  fuelTankL: number;
}

export interface CarUpgrades {
  engine: number; // 0..3
  turbo: number; // 0..2
  brakes: number; // 0..2
  tires: number; // 0..2
}

export interface CarDamageState {
  front: number; // 0..1
  rear: number; // 0..1
  left: number; // 0..1
  right: number; // 0..1
  windshield: number; // 0..1
  engine: number; // 0..1
  scratches: number; // 0..1
  headlightLeftBroken: boolean;
  headlightRightBroken: boolean;
  taillightLeftBroken: boolean;
  taillightRightBroken: boolean;
}

export interface SpawnPoint {
  id: string;
  x: number;
  z: number;
  yaw: number;
  label: string;
  kind: 'road' | 'parking' | 'garage' | 'service';
}

export interface ParkingLotDef {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  rotY?: number;
}

export interface PaintOption {
  id: string;
  name: string;
  uzName: string;
  hex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export interface PlateConfig {
  region: string;
  series: string;
}

export interface RegionInfo {
  code: string;
  name: string;
}

export interface MapLocation {
  id: string;
  name: string;
  uzName: string;
  regionId: string;
  x: number;
  z: number;
  kind: 'region' | 'norin_poi' | 'service' | 'warehouse' | 'property';
  serviceType?: 'fuel' | 'repair' | 'wash' | 'garage' | 'shop';
  priceUzs?: number;
  description?: string;
}

export interface RegionNode {
  id: string;
  name: string;
  capital: string;
  x: number;
  z: number;
  radius: number;
  color: string;
  landmark: 'norin' | 'chorsu' | 'registan' | 'minaret' | 'khiva' | 'modern' | 'valley' | 'desert' | 'south';
}

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  kind: 'highway' | 'city' | 'village';
}

export type CargoType =
  | 'food'
  | 'groceries'
  | 'parcels'
  | 'furniture'
  | 'electronics'
  | 'large';

export interface TaxiOrder {
  id: string;
  passengerName: string;
  pickupId: string;
  pickupName: string;
  pickupX: number;
  pickupZ: number;
  dropoffId: string;
  dropoffName: string;
  dropoffX: number;
  dropoffZ: number;
  distanceM: number;
  fareUzs: number;
  isTutorial?: boolean;
  regionLabel: string;
}

export interface DeliveryOrder {
  id: string;
  cargoType: CargoType;
  cargoLabel: string;
  pickupName: string;
  pickupX: number;
  pickupZ: number;
  dropoffName: string;
  dropoffX: number;
  dropoffZ: number;
  distanceM: number;
  timeLimitSec: number;
  payUzs: number;
  bonusUzs: number;
}

export interface ActiveJob {
  kind: 'taxi' | 'delivery';
  id: string;
  stage: 'to_pickup' | 'to_dropoff';
  label: string;
  sublabel: string;
  pickupX: number;
  pickupZ: number;
  pickupName: string;
  dropoffX: number;
  dropoffZ: number;
  dropoffName: string;
  payUzs: number;
  bonusUzs: number;
  timeLeftSec?: number;
  cargoType?: CargoType;
  passengerName?: string;
  isTutorial?: boolean;
}

export interface PhoneMessage {
  id: string;
  sender: string;
  text: string;
  time: string;
  unread: boolean;
}

export interface PhoneCallLog {
  id: string;
  caller: string;
  subtitle: string;
  time: string;
  type: 'incoming' | 'missed' | 'completed';
}

export interface BankTx {
  id: string;
  label: string;
  amountUzs: number;
  time: string;
}

export interface MissionProgress {
  id: string;
  title: string;
  description: string;
  rewardUzs: number;
  progress: number;
  goal: number;
  completed: boolean;
  claimed: boolean;
}

export interface PropertyDef {
  id: string;
  name: string;
  region: string;
  x: number;
  z: number;
  priceUzs: number;
  description: string;
}

export interface InputState {
  throttle: number;
  brake: number;
  reverse: boolean;
  steerLeft: number;
  steerRight: number;
  steerAxis: number; // -1..+1 continuous steering wheel or gyro (+1 = left)
  handbrake: boolean;
  horn: boolean;
  // On-foot inputs
  moveX: number; // -1..+1 joystick strafe (+1 = right)
  moveY: number; // -1..+1 joystick forward (+1 = forward)
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
}

export interface WorldCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind: 'building' | 'wall' | 'bazaar' | 'pillar' | 'pole' | 'tree';
}

export interface ServiceZone {
  id: string;
  name: string;
  kind: 'fuel' | 'repair' | 'wash' | 'garage' | 'property';
  x: number;
  z: number;
  radius: number;
  costUzs?: number;
  propertyId?: string;
}

export interface InteractPrompt {
  label: string;
  sublabel?: string;
  costUzs?: number;
  actionType:
    | 'enter_car'
    | 'exit_car'
    | 'refuel'
    | 'repair'
    | 'wash'
    | 'garage'
    | 'pickup_taxi'
    | 'dropoff_taxi'
    | 'pickup_cargo'
    | 'dropoff_cargo'
    | 'buy_property';
  propertyId?: string;
}

export interface MinimapEntity {
  x: number;
  z: number;
  yaw: number;
  label?: string;
}

// Multiplayer Types
export type MpConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface RemotePlayerState {
  id: string;
  name: string;
  carId: CarId;
  paintId: string;
  plateRegion: string;
  plateSeries: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  isWalking: boolean;
  crouching: boolean;
  headlights: boolean;
  braking: boolean;
  doorOpen: boolean;
  updatedAt: number;
}

export interface MpChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  time: string;
}

export interface HudSnapshot {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number;
  gearLabel: string;
  transmission: TransmissionMode;
  fuel: number;
  health: number;
  damage: CarDamageState;
  dirt: number;
  odometerKm: number;
  headlights: boolean;
  indicators: IndicatorState;
  indicatorBlinkOn: boolean;
  handbrake: boolean;
  isBraking: boolean;
  isWalking: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  doorOpen: boolean;
  weather: WeatherMode;
  graphicsQuality: GraphicsQuality;
  districtName: string;
  regionName: string;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  carId: CarId;
  playerPos: MinimapEntity;
  carPos: MinimapEntity;
  traffic: MinimapEntity[];
  remotePlayers: MinimapEntity[];
  gpsTarget: { x: number; z: number; label: string; distanceM: number } | null;
  interactPrompt: InteractPrompt | null;
  activeJob: ActiveJob | null;
  fps: number;
}

export interface SaveState {
  playerName: string;
  moneyUzs: number;
  rating: number;
  ratingCount: number;
  taxiCompleted: number;
  deliveriesCompleted: number;
  tutorialDone: boolean;
  selectedCarId: CarId;
  ownedCars: CarId[];
  carPaints: Record<string, string>;
  carPlates: Record<string, PlateConfig>;
  carUpgrades: Record<string, CarUpgrades>;
  ownedProperties: string[];
  transmission: TransmissionMode;
  controlScheme: ControlScheme;
  controlSettings: ControlSettings;
  graphicsQuality: GraphicsQuality;
  odometerKm: number;
  messages: PhoneMessage[];
  calls: PhoneCallLog[];
  transactions: BankTx[];
  missions: MissionProgress[];
}

export type PhoneAppId =
  | 'home'
  | 'taxi'
  | 'delivery'
  | 'gps'
  | 'map'
  | 'multiplayer'
  | 'messages'
  | 'calls'
  | 'bank'
  | 'missions'
  | 'settings';
