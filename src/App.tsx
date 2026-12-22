import { useCallback, useEffect, useRef, useState } from 'react';
import { Car, Globe, Home, Play, RotateCcw, Smartphone as SmartphoneIcon } from 'lucide-react';
import {
  ActiveJob,
  CarId,
  CarUpgrades,
  ControlSettings,
  DeliveryOrder,
  GameMode,
  GraphicsQuality,
  HudSnapshot,
  IndicatorState,
  MpChatMessage,
  MpConnectionStatus,
  PhoneAppId,
  PlateConfig,
  RemotePlayerState,
  SaveState,
  TaxiOrder,
  TimeOfDay,
  TransmissionMode,
  WeatherMode,
} from './game/types';
import { CARS_BY_ID } from './game/carsData';
import { UzbekCarsEngine } from './game/engine';
import { MultiplayerClient } from './game/multiplayer';
import {
  createDefaultControlSettings,
  createDefaultDamage,
  createDefaultSave,
  formatUzs,
  generateDeliveryOrders,
  generateTaxiOrders,
  getNowClockStr,
  makeTutorialTaxiOrder,
  NORIN_SPAWN,
  PROPERTIES,
} from './game/uzbekistanMap';
import { HudOverlay } from './components/HudOverlay';
import { GarageModal } from './components/GarageModal';
import { MobileControls } from './components/MobileControls';
import { Smartphone } from './components/Smartphone';
import { WebsitePage } from './components/WebsitePage';
import { WebsitePage } from './components/WebsitePage';

const STORAGE_KEY = 'uzbekistan_taxi_sim_v1';

const ZERO_UPGRADES: CarUpgrades = { engine: 0, turbo: 0, brakes: 0, tires: 0 };

function getUpgradesFor(map: Record<string, CarUpgrades>, carId: CarId): CarUpgrades {
  return map[carId] ?? { ...ZERO_UPGRADES };
}

function loadSave(): SaveState {
  const def = createDefaultSave();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<SaveState>;
    const ownedCars = Array.isArray(p.ownedCars) && p.ownedCars.length > 0
      ? p.ownedCars.filter((id): id is CarId => Boolean(CARS_BY_ID[id as CarId]))
      : def.ownedCars;
    const safeOwned = ownedCars.length > 0 ? ownedCars : def.ownedCars;
    const selectedCarId: CarId =
      p.selectedCarId && CARS_BY_ID[p.selectedCarId] && safeOwned.includes(p.selectedCarId)
        ? p.selectedCarId
        : safeOwned[0];

    const defCtrl = createDefaultControlSettings();
    const rawCtrl = p.controlSettings;
    const controlSettings: ControlSettings = rawCtrl && typeof rawCtrl === 'object'
      ? {
          scheme:
            rawCtrl.scheme === 'buttons' || rawCtrl.scheme === 'gyro' || rawCtrl.scheme === 'wheel'
              ? rawCtrl.scheme
              : p.controlScheme === 'buttons'
                ? 'buttons'
                : 'wheel',
          gyroSensitivity: Number.isFinite(rawCtrl.gyroSensitivity) ? rawCtrl.gyroSensitivity : defCtrl.gyroSensitivity,
          steerSensitivity: Number.isFinite(rawCtrl.steerSensitivity) ? rawCtrl.steerSensitivity : defCtrl.steerSensitivity,
          wheelSize: Number.isFinite(rawCtrl.wheelSize) ? rawCtrl.wheelSize : defCtrl.wheelSize,
          buttonSize: Number.isFinite(rawCtrl.buttonSize) ? rawCtrl.buttonSize : defCtrl.buttonSize,
          opacity: Number.isFinite(rawCtrl.opacity) ? rawCtrl.opacity : defCtrl.opacity,
          offsets: {
            steer: rawCtrl.offsets?.steer ?? defCtrl.offsets.steer,
            pedals: rawCtrl.offsets?.pedals ?? defCtrl.offsets.pedals,
            actions: rawCtrl.offsets?.actions ?? defCtrl.offsets.actions,
            walkPad: rawCtrl.offsets?.walkPad ?? defCtrl.offsets.walkPad,
          },
        }
      : {
          ...defCtrl,
          scheme: p.controlScheme === 'buttons' ? 'buttons' : 'wheel',
        };

    const gq: GraphicsQuality =
      p.graphicsQuality === 'low' ||
      p.graphicsQuality === 'medium' ||
      p.graphicsQuality === 'high' ||
      p.graphicsQuality === 'ultra'
        ? p.graphicsQuality
        : def.graphicsQuality;

    return {
      playerName: typeof p.playerName === 'string' && p.playerName.trim() ? p.playerName.trim().slice(0, 18) : def.playerName,
      moneyUzs: Number.isFinite(p.moneyUzs) ? Math.max(0, Number(p.moneyUzs)) : def.moneyUzs,
      rating: Number.isFinite(p.rating) ? Math.min(5, Math.max(1, Number(p.rating))) : def.rating,
      ratingCount: Number.isFinite(p.ratingCount) ? Number(p.ratingCount) : def.ratingCount,
      taxiCompleted: Number.isFinite(p.taxiCompleted) ? Number(p.taxiCompleted) : 0,
      deliveriesCompleted: Number.isFinite(p.deliveriesCompleted) ? Number(p.deliveriesCompleted) : 0,
      tutorialDone: Boolean(p.tutorialDone),
      selectedCarId,
      ownedCars: safeOwned,
      carPaints: p.carPaints && typeof p.carPaints === 'object' ? p.carPaints : def.carPaints,
      carPlates: p.carPlates && typeof p.carPlates === 'object' ? p.carPlates : def.carPlates,
      carUpgrades: p.carUpgrades && typeof p.carUpgrades === 'object' ? p.carUpgrades : {},
      ownedProperties: Array.isArray(p.ownedProperties) ? p.ownedProperties : [],
      transmission: p.transmission === 'manual' ? 'manual' : 'auto',
      controlScheme: controlSettings.scheme,
      controlSettings,
      graphicsQuality: gq,
      odometerKm: Number.isFinite(p.odometerKm) ? Number(p.odometerKm) : 0,
      messages: Array.isArray(p.messages) && p.messages.length > 0 ? p.messages : def.messages,
      calls: Array.isArray(p.calls) && p.calls.length > 0 ? p.calls : def.calls,
      transactions: Array.isArray(p.transactions) && p.transactions.length > 0 ? p.transactions : def.transactions,
      missions: Array.isArray(p.missions) && p.missions.length > 0 ? p.missions : def.missions,
    };
  } catch {
    return def;
  }
}

function persistSave(s: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota errors
  }
}

function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 820;
}

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpm: 800,
  redlineRpm: 6500,
  gear: 1,
  gearLabel: '1',
  transmission: 'auto',
  fuel: 86,
  health: 100,
  damage: createDefaultDamage(),
  dirt: 8,
  odometerKm: 0,
  headlights: false,
  indicators: 'off',
  indicatorBlinkOn: false,
  handbrake: false,
  isBraking: false,
  isWalking: false,
  isCrouching: false,
  isSprinting: false,
  doorOpen: false,
  weather: 'clear',
  graphicsQuality: 'high',
  districtName: 'Norin Markazi',
  regionName: 'Norin tumani',
  cameraMode: 'chase',
  timeOfDay: 'day',
  carId: 'nexia2',
  playerPos: { x: NORIN_SPAWN.x, z: NORIN_SPAWN.z, yaw: NORIN_SPAWN.yaw },
  carPos: { x: NORIN_SPAWN.x, z: NORIN_SPAWN.z, yaw: NORIN_SPAWN.yaw },
  traffic: [],
  remotePlayers: [],
  gpsTarget: null,
  interactPrompt: null,
  activeJob: null,
  fps: 60,
};

export default function App() {
  const initialSave = useRef<SaveState>(loadSave()).current;
  const saveRef = useRef<SaveState>(initialSave);
  const [save, setSave] = useState<SaveState>(initialSave);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<UzbekCarsEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const modeRef = useRef<GameMode>('title');
  const phoneOpenRef = useRef(false);
  const hudRef = useRef<HudSnapshot>(INITIAL_HUD);
  const keysHeld = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const showWebsiteRef = useRef(true);
  const pendingLaunchRef = useRef<{
    mode: 'playing' | 'garage';
    carId?: CarId;
    spawn?: { x: number; z: number; label: string };
  } | null>(null);

  const [showWebsite, setShowWebsite] = useState(true);
  const [mode, setMode] = useState<GameMode>('title');
  const [previewCarId, setPreviewCarId] = useState<CarId>(initialSave.selectedCarId);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneInitialApp, setPhoneInitialApp] = useState<PhoneAppId>('home');
  const [customizeMode, setCustomizeMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showTouch, setShowTouch] = useState<boolean>(() => isTouchDevice());
  const [hud, setHud] = useState<HudSnapshot>({
    ...INITIAL_HUD,
    carId: initialSave.selectedCarId,
    graphicsQuality: initialSave.graphicsQuality,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [taxiOrders, setTaxiOrders] = useState<TaxiOrder[]>(() => {
    const base = generateTaxiOrders(NORIN_SPAWN.x, NORIN_SPAWN.z);
    return initialSave.tutorialDone ? base : [makeTutorialTaxiOrder(), ...base];
  });
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrder[]>(() =>
    generateDeliveryOrders(NORIN_SPAWN.x, NORIN_SPAWN.z)
  );

  // Multiplayer State
  const [mpStatus, setMpStatus] = useState<MpConnectionStatus>('disconnected');
  const [mpRoomCode, setMpRoomCode] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpPlayers, setMpPlayers] = useState<RemotePlayerState[]>([]);
  const [mpChat, setMpChat] = useState<MpChatMessage[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const commitSave = useCallback((updater: (prev: SaveState) => SaveState) => {
    const next = updater(saveRef.current);
    saveRef.current = next;
    persistSave(next);
    setSave(next);
    return next;
  }, []);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    showWebsiteRef.current = showWebsite;
  }, [showWebsite]);

  useEffect(() => {
    phoneOpenRef.current = phoneOpen;
  }, [phoneOpen]);

  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const addTx = (prev: SaveState, label: string, amountUzs: number) => [
    {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      label,
      amountUzs,
      time: getNowClockStr(),
    },
    ...prev.transactions,
  ].slice(0, 30);

  // Mount Multiplayer WebSocket Client
  useEffect(() => {
    const client = new MultiplayerClient({
      onStatusChange: (status, err) => {
        setMpStatus(status);
        if (err) setMpError(err);
        else if (status === 'connected') setMpError(null);
      },
      onRoomJoined: (code, selfId, players, chat) => {
        setMpRoomCode(code);
        setMpError(null);
        setMpChat(chat);
        const others = players.filter((p) => p.id !== selfId);
        setMpPlayers(others);
        engineRef.current?.clearRemotePlayers();
        others.forEach((p) => engineRef.current?.upsertRemotePlayer(p));
        showToast(`Joined Online Room ${code}`);
      },
      onRoomLeft: () => {
        setMpRoomCode(null);
        setMpPlayers([]);
        setMpChat([]);
        engineRef.current?.clearRemotePlayers();
      },
      onPlayerJoined: (player) => {
        setMpPlayers((prev) => [...prev.filter((p) => p.id !== player.id), player]);
        engineRef.current?.upsertRemotePlayer(player);
        showToast(`${player.name} joined the room`);
      },
      onPlayerState: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
        setMpPlayers((prev) => {
          const idx = prev.findIndex((p) => p.id === player.id);
          if (idx === -1) return [...prev, player];
          const copy = prev.slice();
          copy[idx] = player;
          return copy;
        });
      },
      onPlayerLeft: (id, name) => {
        engineRef.current?.removeRemotePlayer(id);
        setMpPlayers((prev) => prev.filter((p) => p.id !== id));
        showToast(`${name} left the room`);
      },
      onChat: (message) => {
        setMpChat((prev) => [...prev.slice(-59), message]);
      },
      onError: (msg) => {
        setMpError(msg);
        showToast(msg);
      },
    });
    mpClientRef.current = client;

    return () => {
      client.dispose();
      mpClientRef.current = null;
    };
  }, [showToast]);

  // 12 Hz state broadcast while inside an online room
  useEffect(() => {
    if (!mpRoomCode) return;
    const id = window.setInterval(() => {
      const eng = engineRef.current;
      const client = mpClientRef.current;
      if (!eng || !client) return;
      client.sendState(eng.getLocalBroadcastState(saveRef.current.playerName));
    }, 85);
    return () => window.clearInterval(id);
  }, [mpRoomCode]);

  // Mount Three.js engine when entering game/garage mode (keeps website ultra-fast on mobile!)
  useEffect(() => {
    if (showWebsite || !mountRef.current) return;
    const s = saveRef.current;
    const launch = pendingLaunchRef.current;
    pendingLaunchRef.current = null;
    const startCarId = launch?.carId && CARS_BY_ID[launch.carId] ? launch.carId : s.selectedCarId;
    const spec = CARS_BY_ID[startCarId];
    const engine = new UzbekCarsEngine({
      container: mountRef.current,
      initialCarId: startCarId,
      initialPaintId: s.carPaints[startCarId] || spec.defaultPaint,
      initialPlate: s.carPlates[startCarId] || spec.defaultPlate,
      initialTransmission: s.transmission,
      initialUpgrades: getUpgradesFor(s.carUpgrades, s.selectedCarId),
      initialOdometer: s.odometerKm,
      initialGraphicsQuality: s.graphicsQuality,
      initialSteerSensitivity: s.controlSettings.steerSensitivity,
      ownedProperties: s.ownedProperties,
      onHudUpdate: (snap) => {
        setHud(snap);
        if (Math.abs(snap.odometerKm - saveRef.current.odometerKm) > 0.25) {
          commitSave((prev) => ({ ...prev, odometerKm: snap.odometerKm }));
        }
      },
      onNotify: (msg) => showToast(msg),
      onOpenGarage: () => {
        keysHeld.current.clear();
        engineRef.current?.resetInput();
        setPhoneOpen(false);
        setCustomizeMode(false);
        setPreviewCarId(saveRef.current.selectedCarId);
        engineRef.current?.setMode('garage');
        setMode('garage');
      },
      onJobStageChange: (job) => {
        if (job.kind === 'taxi') {
          showToast(`${job.passengerName} boarded! Drive to ${job.dropoffName}.`);
        } else {
          showToast(`Loaded ${job.label}! Deliver to ${job.dropoffName}.`);
        }
      },
      onJobComplete: (job, earnedUzs, bonusEarned) => {
        const isTut = Boolean(job.isTutorial);
        commitSave((prev) => {
          const nextTaxi = job.kind === 'taxi' ? prev.taxiCompleted + 1 : prev.taxiCompleted;
          const nextDel = job.kind === 'delivery' ? prev.deliveriesCompleted + 1 : prev.deliveriesCompleted;
          const nextCount = prev.ratingCount + 1;
          const nextRating = Math.min(
            5,
            (prev.rating * prev.ratingCount + (bonusEarned || job.kind === 'taxi' ? 5 : 4.6)) / nextCount
          );
          const nextMissions = prev.missions.map((m) => {
            if (m.id === 'm_tutorial' && isTut) {
              return { ...m, progress: 1, completed: true };
            }
            if (m.id === 'm_taxi_3' && job.kind === 'taxi') {
              const prog = Math.min(m.goal, nextTaxi);
              return { ...m, progress: prog, completed: prog >= m.goal };
            }
            if (m.id === 'm_delivery_2' && job.kind === 'delivery') {
              const prog = Math.min(m.goal, nextDel);
              return { ...m, progress: prog, completed: prog >= m.goal };
            }
            return m;
          });
          const nextMessages = isTut
            ? [
                {
                  id: `msg_tut_done_${Date.now()}`,
                  sender: 'Norin Dispatch',
                  text: 'Ajoyib! Tutorial complete. Open your Phone for more Taxi & Delivery jobs or join Online Multiplayer across Uzbekistan!',
                  time: getNowClockStr(),
                  unread: true,
                },
                ...prev.messages,
              ]
            : prev.messages;
          return {
            ...prev,
            moneyUzs: prev.moneyUzs + earnedUzs,
            taxiCompleted: nextTaxi,
            deliveriesCompleted: nextDel,
            tutorialDone: prev.tutorialDone || isTut,
            rating: nextRating,
            ratingCount: nextCount,
            transactions: addTx(prev, `${job.kind === 'taxi' ? 'Taxi' : 'Delivery'}: ${job.dropoffName}`, earnedUzs),
            missions: nextMissions,
            messages: nextMessages,
          };
        });
        const pos = hudRef.current.playerPos;
        if (job.kind === 'taxi') {
          setTaxiOrders(generateTaxiOrders(pos.x, pos.z));
        } else {
          setDeliveryOrders(generateDeliveryOrders(pos.x, pos.z));
        }
        showToast(`+${formatUzs(earnedUzs)}${bonusEarned ? ' (Fast bonus!)' : ''}`);
      },
      onServicePaid: (_kind, costUzs, label) => {
        if (saveRef.current.moneyUzs < costUzs) {
          showToast(`Not enough money! Need ${formatUzs(costUzs)}.`);
          return false;
        }
        commitSave((prev) => ({
          ...prev,
          moneyUzs: prev.moneyUzs - costUzs,
          transactions: addTx(prev, label, -costUzs),
        }));
        showToast(`${label} (−${formatUzs(costUzs)})`);
        return true;
      },
      onBuyProperty: (propertyId) => {
        handleBuyPropertyRef.current(propertyId);
      },
    });
    engineRef.current = engine;

    if (launch) {
      if (launch.carId) setPreviewCarId(startCarId);
      if (launch.spawn) {
        engine.teleportTo(launch.spawn.x, launch.spawn.z, Math.PI / 2);
        showToast(`${launch.spawn.label} hududiga xush kelibsiz!`);
      }
      if (launch.mode === 'garage') {
        engine.setMode('garage');
        setMode('garage');
      } else {
        engine.setMode('playing');
        setMode('playing');
        if (!s.tutorialDone && !launch.spawn) {
          const tut = makeTutorialTaxiOrder();
          engine.setActiveJob({
            kind: 'taxi',
            id: tut.id,
            stage: 'to_pickup',
            label: tut.passengerName,
            sublabel: tut.pickupName,
            pickupX: tut.pickupX,
            pickupZ: tut.pickupZ,
            pickupName: tut.pickupName,
            dropoffX: tut.dropoffX,
            dropoffZ: tut.dropoffZ,
            dropoffName: tut.dropoffName,
            payUzs: tut.fareUzs,
            bonusUzs: 0,
            passengerName: tut.passengerName,
            isTutorial: true,
          });
        }
      }
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showWebsite]);

  const handleBuyProperty = useCallback(
    (propertyId: string) => {
      const prop = PROPERTIES.find((p) => p.id === propertyId);
      if (!prop) return;
      if (saveRef.current.ownedProperties.includes(propertyId)) {
        showToast('Already owned!');
        return;
      }
      if (saveRef.current.moneyUzs < prop.priceUzs) {
        showToast(`Need ${formatUzs(prop.priceUzs)} to buy ${prop.name}.`);
        return;
      }
      const next = commitSave((prev) => {
        const owned = [...prev.ownedProperties, propertyId];
        return {
          ...prev,
          moneyUzs: prev.moneyUzs - prop.priceUzs,
          ownedProperties: owned,
          transactions: addTx(prev, `Bought ${prop.name}`, -prop.priceUzs),
          missions: prev.missions.map((m) =>
            m.id === 'm_buy_house' ? { ...m, progress: 1, completed: true } : m
          ),
        };
      });
      engineRef.current?.setOwnedProperties(next.ownedProperties);
      showToast(`Purchased ${prop.name}!`);
    },
    [commitSave, showToast]
  );

  const handleBuyPropertyRef = useRef(handleBuyProperty);
  handleBuyPropertyRef.current = handleBuyProperty;

  const pushKeyboardInput = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const k = keysHeld.current;
    const walking = hudRef.current.isWalking;
    engine.setInput({
      throttle: k.has('KeyW') || k.has('ArrowUp') ? 1 : 0,
      brake: k.has('KeyS') || k.has('ArrowDown') ? 1 : 0,
      steerLeft: k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0,
      steerRight: k.has('KeyD') || k.has('ArrowRight') ? 1 : 0,
      handbrake: !walking && k.has('Space'),
      jump: walking && k.has('Space'),
      sprint: walking && (k.has('ShiftLeft') || k.has('ShiftRight')),
      crouch: walking && k.has('KeyC'),
      horn: k.has('KeyH'),
    });
  }, []);

  const handleOpenPhone = useCallback((app: PhoneAppId = 'home') => {
    keysHeld.current.clear();
    engineRef.current?.resetInput();
    engineRef.current?.unlockAudio();
    setCustomizeMode(false);
    setPhoneInitialApp(app);
    setPhoneOpen(true);
  }, []);

  const handleOpenGarage = useCallback(() => {
    keysHeld.current.clear();
    engineRef.current?.resetInput();
    setPhoneOpen(false);
    setCustomizeMode(false);
    setPreviewCarId(saveRef.current.selectedCarId);
    engineRef.current?.setMode('garage');
    setMode('garage');
  }, []);

  const handleCloseGarage = useCallback(() => {
    const ownedId = saveRef.current.selectedCarId;
    if (previewCarId !== ownedId) {
      const spec = CARS_BY_ID[ownedId];
      engineRef.current?.setCar(
        ownedId,
        saveRef.current.carPaints[ownedId] || spec.defaultPaint,
        saveRef.current.carPlates[ownedId] || spec.defaultPlate,
        getUpgradesFor(saveRef.current.carUpgrades, ownedId)
      );
      setPreviewCarId(ownedId);
    }
    engineRef.current?.setMode('playing');
    setMode('playing');
  }, [previewCarId]);

  const handleChangeTransmission = useCallback(
    (next: TransmissionMode) => {
      engineRef.current?.setTransmission(next);
      commitSave((prev) => ({ ...prev, transmission: next }));
    },
    [commitSave]
  );

  const handleUpdateControlSettings = useCallback(
    (patch: Partial<ControlSettings>) => {
      const next = commitSave((prev) => {
        const updated: ControlSettings = { ...prev.controlSettings, ...patch };
        return {
          ...prev,
          controlScheme: updated.scheme,
          controlSettings: updated,
        };
      });
      if (patch.steerSensitivity !== undefined) {
        engineRef.current?.setSteerSensitivity(next.controlSettings.steerSensitivity);
      }
      if (patch.scheme) {
        showToast(
          `Steering: ${
            patch.scheme === 'wheel'
              ? 'Wheel'
              : patch.scheme === 'gyro'
                ? 'Gyroscope (Tilt)'
                : 'Arrow Buttons'
          }`
        );
      }
    },
    [commitSave, showToast]
  );

  const handleSetGraphicsQuality = useCallback(
    (q: GraphicsQuality) => {
      engineRef.current?.setGraphicsQuality(q);
      commitSave((prev) => ({ ...prev, graphicsQuality: q }));
      showToast(`Graphics: ${q.toUpperCase()}`);
    },
    [commitSave, showToast]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showWebsiteRef.current) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }

      if (modeRef.current === 'title') {
        if (code === 'Enter' || code === 'Space') handleStartPlay();
        else if (code === 'KeyG') handleOpenGarage();
        return;
      }

      if (code === 'Escape') {
        if (customizeMode) setCustomizeMode(false);
        else if (phoneOpenRef.current) setPhoneOpen(false);
        else if (modeRef.current === 'garage') handleCloseGarage();
        else if (modeRef.current === 'playing') {
          keysHeld.current.clear();
          engineRef.current?.resetInput();
          engineRef.current?.setMode('paused');
          setMode('paused');
        } else if (modeRef.current === 'paused') {
          engineRef.current?.setMode('playing');
          setMode('playing');
        }
        return;
      }

      if ((code === 'KeyP' || code === 'Tab') && !e.repeat && modeRef.current === 'playing') {
        if (phoneOpenRef.current) setPhoneOpen(false);
        else handleOpenPhone('home');
        return;
      }

      if (code === 'KeyG' && !e.repeat) {
        if (modeRef.current === 'playing' || modeRef.current === 'paused') handleOpenGarage();
        else if (modeRef.current === 'garage') handleCloseGarage();
        return;
      }

      if (modeRef.current !== 'playing' || phoneOpenRef.current) return;

      if (!e.repeat) {
        if (code === 'KeyF') engineRef.current?.toggleEnterExitCar();
        if (code === 'KeyL') engineRef.current?.toggleHeadlights();
        if (code === 'KeyZ') engineRef.current?.setIndicators('left');
        if (code === 'KeyX') engineRef.current?.setIndicators('right');
        if (code === 'KeyC' && !hudRef.current.isWalking) engineRef.current?.setIndicators('hazard');
        if (code === 'KeyV') engineRef.current?.cycleCamera();
        if (code === 'KeyE') {
          if (hudRef.current.interactPrompt) engineRef.current?.triggerInteract();
          else engineRef.current?.shiftGear(1);
        }
        if (code === 'KeyQ') engineRef.current?.shiftGear(-1);
        if (code === 'KeyM') {
          handleChangeTransmission(saveRef.current.transmission === 'auto' ? 'manual' : 'auto');
        }
      }

      keysHeld.current.add(code);
      pushKeyboardInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeld.current.delete(e.code);
      pushKeyboardInput();
    };

    const onBlur = () => {
      keysHeld.current.clear();
      engineRef.current?.resetInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customizeMode, handleChangeTransmission, handleCloseGarage, handleOpenGarage, handleOpenPhone, pushKeyboardInput]);

  const handleAcceptTaxi = useCallback((order: TaxiOrder) => {
    const job: ActiveJob = {
      kind: 'taxi',
      id: order.id,
      stage: 'to_pickup',
      label: order.passengerName,
      sublabel: order.pickupName,
      pickupX: order.pickupX,
      pickupZ: order.pickupZ,
      pickupName: order.pickupName,
      dropoffX: order.dropoffX,
      dropoffZ: order.dropoffZ,
      dropoffName: order.dropoffName,
      payUzs: order.fareUzs,
      bonusUzs: 0,
      passengerName: order.passengerName,
      isTutorial: order.isTutorial,
    };
    engineRef.current?.setActiveJob(job);
    setTaxiOrders((prev) => prev.filter((o) => o.id !== order.id));
    showToast(`Drive to ${order.pickupName} to pick up ${order.passengerName}.`);
  }, [showToast]);

  const handleAcceptDelivery = useCallback((order: DeliveryOrder) => {
    const job: ActiveJob = {
      kind: 'delivery',
      id: order.id,
      stage: 'to_pickup',
      label: order.cargoLabel,
      sublabel: order.pickupName,
      pickupX: order.pickupX,
      pickupZ: order.pickupZ,
      pickupName: order.pickupName,
      dropoffX: order.dropoffX,
      dropoffZ: order.dropoffZ,
      dropoffName: order.dropoffName,
      payUzs: order.payUzs,
      bonusUzs: order.bonusUzs,
      timeLeftSec: order.timeLimitSec,
      cargoType: order.cargoType,
    };
    engineRef.current?.setActiveJob(job);
    setDeliveryOrders((prev) => prev.filter((d) => d.id !== order.id));
    showToast(`Go to ${order.pickupName} to load ${order.cargoLabel}.`);
  }, [showToast]);

  const handleStartPlay = useCallback(() => {
    engineRef.current?.setMode('playing');
    setMode('playing');
    if (!saveRef.current.tutorialDone && !hudRef.current.activeJob) {
      const tut = makeTutorialTaxiOrder();
      handleAcceptTaxi(tut);
    }
  }, [handleAcceptTaxi]);

  const handleSelectGarageCar = (id: CarId) => {
    const spec = CARS_BY_ID[id];
    setPreviewCarId(id);
    const paint = saveRef.current.carPaints[id] || spec.defaultPaint;
    const plate = saveRef.current.carPlates[id] || spec.defaultPlate;
    const up = getUpgradesFor(saveRef.current.carUpgrades, id);
    engineRef.current?.setCar(id, paint, plate, up);
    if (saveRef.current.ownedCars.includes(id)) {
      commitSave((prev) => ({ ...prev, selectedCarId: id }));
    }
  };

  const handleBuyCar = (id: CarId) => {
    const spec = CARS_BY_ID[id];
    if (saveRef.current.ownedCars.includes(id)) return;
    if (saveRef.current.moneyUzs < spec.priceUzs) {
      showToast(`Need ${formatUzs(spec.priceUzs)} to buy ${spec.name}.`);
      return;
    }
    commitSave((prev) => {
      const owned = [...prev.ownedCars, id];
      return {
        ...prev,
        moneyUzs: prev.moneyUzs - spec.priceUzs,
        ownedCars: owned,
        selectedCarId: id,
        carPaints: { ...prev.carPaints, [id]: prev.carPaints[id] || spec.defaultPaint },
        carPlates: { ...prev.carPlates, [id]: prev.carPlates[id] || spec.defaultPlate },
        transactions: addTx(prev, `Bought ${spec.name}`, -spec.priceUzs),
        missions: prev.missions.map((m) =>
          m.id === 'm_buy_car'
            ? { ...m, progress: Math.min(m.goal, owned.length), completed: owned.length >= m.goal }
            : m
        ),
      };
    });
    showToast(`Congratulations! You now own ${spec.name}.`);
  };

  const handleUpgrade = (part: keyof CarUpgrades, costUzs: number) => {
    if (!saveRef.current.ownedCars.includes(previewCarId)) return;
    if (saveRef.current.moneyUzs < costUzs) {
      showToast(`Need ${formatUzs(costUzs)} for ${part} upgrade.`);
      return;
    }
    const nextSave = commitSave((prev) => {
      const cur = getUpgradesFor(prev.carUpgrades, previewCarId);
      const updated: CarUpgrades = { ...cur, [part]: cur[part] + 1 };
      return {
        ...prev,
        moneyUzs: prev.moneyUzs - costUzs,
        carUpgrades: { ...prev.carUpgrades, [previewCarId]: updated },
        transactions: addTx(prev, `${CARS_BY_ID[previewCarId].name} ${part} upgrade`, -costUzs),
      };
    });
    engineRef.current?.setUpgrades(getUpgradesFor(nextSave.carUpgrades, previewCarId));
    showToast(`Upgraded ${part} to Lv ${nextSave.carUpgrades[previewCarId][part]}!`);
  };

  const handleRepairCar = (costUzs: number) => {
    if (!saveRef.current.ownedCars.includes(previewCarId)) return;
    if (costUzs <= 0) return;
    if (saveRef.current.moneyUzs < costUzs) {
      showToast(`Not enough money! Need ${formatUzs(costUzs)} to repair.`);
      return;
    }
    commitSave((prev) => ({
      ...prev,
      moneyUzs: prev.moneyUzs - costUzs,
      transactions: addTx(prev, `${CARS_BY_ID[previewCarId].name} repair`, -costUzs),
    }));
    engineRef.current?.repairCar();
    showToast(`Vehicle fully repaired (−${formatUzs(costUzs)})`);
  };

  const handleSelectPaint = (pId: string) => {
    engineRef.current?.setPaint(pId);
    commitSave((prev) => ({
      ...prev,
      carPaints: { ...prev.carPaints, [previewCarId]: pId },
    }));
  };

  const handleChangePlate = (nextPlate: PlateConfig) => {
    engineRef.current?.setPlate(nextPlate);
    commitSave((prev) => ({
      ...prev,
      carPlates: { ...prev.carPlates, [previewCarId]: nextPlate },
    }));
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.unlockAudio();
      engineRef.current?.setMuted(next);
      return next;
    });
  };

  const handleCycleWeather = () => {
    const order: WeatherMode[] = ['clear', 'rain', 'fog'];
    const next = order[(order.indexOf(hud.weather) + 1) % order.length];
    engineRef.current?.setWeather(next);
    showToast(`Weather: ${next.toUpperCase()}`);
  };

  const handleResetSave = () => {
    const def = createDefaultSave();
    saveRef.current = def;
    persistSave(def);
    setSave(def);
    setPreviewCarId(def.selectedCarId);
    const spec = CARS_BY_ID[def.selectedCarId];
    engineRef.current?.setActiveJob(null);
    engineRef.current?.setOwnedProperties([]);
    engineRef.current?.setGraphicsQuality(def.graphicsQuality);
    engineRef.current?.setSteerSensitivity(def.controlSettings.steerSensitivity);
    engineRef.current?.setCar(
      def.selectedCarId,
      def.carPaints[def.selectedCarId] || spec.defaultPaint,
      def.carPlates[def.selectedCarId] || spec.defaultPlate,
      ZERO_UPGRADES
    );
    engineRef.current?.teleportTo(NORIN_SPAWN.x, NORIN_SPAWN.z, NORIN_SPAWN.yaw);
    engineRef.current?.repairCar();
    setTaxiOrders([makeTutorialTaxiOrder(), ...generateTaxiOrders(NORIN_SPAWN.x, NORIN_SPAWN.z)]);
    setDeliveryOrders(generateDeliveryOrders(NORIN_SPAWN.x, NORIN_SPAWN.z));
    setPhoneOpen(false);
    showToast('Progress reset to Norin District.');
  };

  const unreadMsg = save.messages.filter((m) => m.unread).length;
  const claimableMissions = save.missions.filter((m) => m.completed && !m.claimed).length;
  const phoneBadge = unreadMsg + claimableMissions;

  const activePaintId = save.carPaints[previewCarId] || CARS_BY_ID[previewCarId].defaultPaint;
  const activePlate = save.carPlates[previewCarId] || CARS_BY_ID[previewCarId].defaultPlate;
  const activeUpgrades = getUpgradesFor(save.carUpgrades, previewCarId);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1118]">
      {showWebsite && (
        <WebsitePage
          onStartGame={() => {
            pendingLaunchRef.current = { mode: 'playing' };
            setShowWebsite(false);
          }}
          onOpenGarageCar={(carId) => {
            pendingLaunchRef.current = {
              mode: 'garage',
              carId: carId ?? saveRef.current.selectedCarId,
            };
            setShowWebsite(false);
          }}
          onStartAtLocation={(x, z, label) => {
            pendingLaunchRef.current = { mode: 'playing', spawn: { x, z, label } };
            setShowWebsite(false);
          }}
        />
      )}

      {/* Isolated Full-Viewport WebGL Canvas (mounted when active in game/garage) */}
      {!showWebsite && <div ref={mountRef} className="absolute inset-0 w-full h-full" />}

      {/* TITLE SCREEN */}
      {!showWebsite && mode === 'title' && (
        <div
          className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,14,22,0.58) 0%, rgba(8,14,22,0.0) 38%, rgba(8,14,22,0.10) 64%, rgba(8,14,22,0.82) 100%)',
          }}
        >
          <div className="flex flex-col items-start gap-2">
            <svg
              viewBox="0 0 500 94"
              className="w-[300px] sm:w-[440px] h-auto drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
              role="img"
              aria-label="O'zbekiston Taxi Simulator"
            >
              <rect x="0" y="6" width="142" height="4" rx="2" fill="#0099b5" />
              <rect x="146" y="6" width="10" height="4" rx="1" fill="#ce1126" />
              <rect x="160" y="6" width="100" height="4" rx="2" fill="#ffffff" />
              <rect x="264" y="6" width="10" height="4" rx="1" fill="#ce1126" />
              <rect x="278" y="6" width="142" height="4" rx="2" fill="#1eb53a" />
              <text
                x="0"
                y="56"
                fill="#f8fafc"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontSize="43"
                letterSpacing="2"
              >
                O&apos;ZBEKISTON
              </text>
              <text
                x="2"
                y="84"
                fill="#fbbf24"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontSize="24"
                letterSpacing="5.5"
              >
                TAXI SIMULATOR
              </text>
            </svg>
            <p className="text-xs sm:text-sm text-slate-200 font-medium tracking-wide drop-shadow">
              Norin · All 13 Regions · Taxi &amp; Delivery · 13 Uzbek Cars · Online Multiplayer
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 pointer-events-auto">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleStartPlay}
                className="h-12 px-8 rounded-lg font-display font-bold text-base tracking-wider uppercase bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 shadow-xl flex items-center gap-2 transition-all whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-current" />
                Play
              </button>
              <button
                onClick={handleOpenGarage}
                className="h-12 px-5 rounded-lg font-display font-semibold text-sm tracking-wide border border-white/25 text-white hover:bg-white/15 flex items-center gap-2 transition-colors whitespace-nowrap"
                style={{ background: 'rgba(11, 17, 26, 0.76)' }}
              >
                <Car className="w-4 h-4 text-sky-300" />
                Garage (13)
              </button>
              <button
                onClick={() => setShowWebsite(true)}
                className="h-12 px-4 rounded-lg font-display font-semibold text-sm tracking-wide border border-white/20 text-slate-200 hover:text-white hover:bg-white/15 flex items-center gap-2 transition-colors whitespace-nowrap"
                style={{ background: 'rgba(11, 17, 26, 0.72)' }}
              >
                <Globe className="w-4 h-4 text-amber-300" />
                Sayt
              </button>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-200/90 font-medium tracking-wide">
              WASD Drive/Walk · F Exit/Enter · E Interact · P Phone · V Cam · G Garage
            </p>
          </div>
        </div>
      )}

      {/* PLAYING HUD, PHONE & MOBILE TOUCH CONTROLS */}
      {!showWebsite && mode === 'playing' && (
        <>
          <HudOverlay
            hud={hud}
            moneyUzs={save.moneyUzs}
            rating={save.rating}
            phoneBadge={phoneBadge}
            mpRoomCode={mpRoomCode}
            mpOnlineCount={mpPlayers.length + 1}
            muted={muted}
            showTouchControls={showTouch}
            onOpenGarage={handleOpenGarage}
            onOpenPhone={() => handleOpenPhone('home')}
            onOpenOnline={() => handleOpenPhone('multiplayer')}
            onOpenMap={() => handleOpenPhone('map')}
            onToggleMute={handleToggleMute}
            onCycleCamera={() => engineRef.current?.cycleCamera()}
            onSetTimeOfDay={(t: TimeOfDay) => engineRef.current?.setTimeOfDay(t)}
            onCycleWeather={handleCycleWeather}
            onToggleTouch={() => setShowTouch((v) => !v)}
            onPause={() => {
              keysHeld.current.clear();
              engineRef.current?.resetInput();
              setPhoneOpen(false);
              setCustomizeMode(false);
              engineRef.current?.setMode('paused');
              setMode('paused');
            }}
            onToggleLights={() => engineRef.current?.toggleHeadlights()}
            onSetIndicator={(s: IndicatorState) => {
              engineRef.current?.unlockAudio();
              engineRef.current?.setIndicators(s);
            }}
            onToggleTransmission={() =>
              handleChangeTransmission(save.transmission === 'auto' ? 'manual' : 'auto')
            }
            onEnterExit={() => engineRef.current?.toggleEnterExitCar()}
            onInteract={() => engineRef.current?.triggerInteract()}
          />

          {!phoneOpen && (
            <MobileControls
              visible={showTouch}
              settings={save.controlSettings}
              customizeMode={customizeMode}
              transmission={save.transmission}
              isWalking={hud.isWalking}
              isCrouching={hud.isCrouching}
              isSprinting={hud.isSprinting}
              hasInteract={Boolean(hud.interactPrompt)}
              phoneBadge={phoneBadge}
              onInput={(partial) => {
                engineRef.current?.unlockAudio();
                engineRef.current?.setInput(partial);
              }}
              onShift={(delta) => engineRef.current?.shiftGear(delta)}
              onEnterExit={() => engineRef.current?.toggleEnterExitCar()}
              onInteract={() => engineRef.current?.triggerInteract()}
              onOpenPhone={() => handleOpenPhone('home')}
              onCycleCamera={() => engineRef.current?.cycleCamera()}
              onUpdateSettings={handleUpdateControlSettings}
              onExitCustomize={() => {
                setCustomizeMode(false);
                showToast('Control layout saved!');
              }}
            />
          )}

          <Smartphone
            open={phoneOpen}
            onClose={() => setPhoneOpen(false)}
            initialApp={phoneInitialApp}
            playerName={save.playerName}
            moneyUzs={save.moneyUzs}
            rating={save.rating}
            ownedCarsCount={save.ownedCars.length}
            ownedProperties={save.ownedProperties}
            playerPos={hud.playerPos}
            activeJob={hud.activeJob}
            taxiOrders={taxiOrders}
            deliveryOrders={deliveryOrders}
            messages={save.messages}
            calls={save.calls}
            transactions={save.transactions}
            missions={save.missions}
            gpsTarget={hud.gpsTarget}
            timeOfDay={hud.timeOfDay}
            weather={hud.weather}
            graphicsQuality={save.graphicsQuality}
            transmission={save.transmission}
            controlSettings={save.controlSettings}
            muted={muted}
            mpStatus={mpStatus}
            mpRoomCode={mpRoomCode}
            mpError={mpError}
            mpPlayers={mpPlayers}
            mpChat={mpChat}
            onChangePlayerName={(name) => commitSave((prev) => ({ ...prev, playerName: name }))}
            onCreateRoom={() => {
              const eng = engineRef.current;
              if (!eng) return;
              mpClientRef.current?.createRoom(eng.getLocalBroadcastState(saveRef.current.playerName || 'Driver'));
            }}
            onJoinRoom={(code) => {
              const eng = engineRef.current;
              if (!eng) return;
              mpClientRef.current?.joinRoom(code, eng.getLocalBroadcastState(saveRef.current.playerName || 'Driver'));
            }}
            onLeaveRoom={() => {
              mpClientRef.current?.leaveRoom();
              showToast('Left online room.');
            }}
            onSendChat={(text) => mpClientRef.current?.sendChat(text)}
            onAcceptTaxi={handleAcceptTaxi}
            onRejectTaxi={(id) => setTaxiOrders((prev) => prev.filter((o) => o.id !== id))}
            onRefreshTaxi={() => {
              const p = hudRef.current.playerPos;
              const fresh = generateTaxiOrders(p.x, p.z);
              setTaxiOrders(saveRef.current.tutorialDone ? fresh : [makeTutorialTaxiOrder(), ...fresh]);
            }}
            onAcceptDelivery={handleAcceptDelivery}
            onRejectDelivery={(id) => setDeliveryOrders((prev) => prev.filter((d) => d.id !== id))}
            onRefreshDelivery={() => {
              const p = hudRef.current.playerPos;
              setDeliveryOrders(generateDeliveryOrders(p.x, p.z));
            }}
            onCancelJob={() => {
              engineRef.current?.setActiveJob(null);
              showToast('Job cancelled.');
            }}
            onSetWaypoint={(wp) => {
              engineRef.current?.setCustomWaypoint(wp);
              if (wp) showToast(`GPS set to ${wp.label}`);
            }}
            onFastTravel={(x, z, label) => {
              engineRef.current?.teleportTo(x, z, Math.PI / 2);
              showToast(`Arrived in ${label}`);
            }}
            onMarkMessagesRead={() => {
              commitSave((prev) => ({
                ...prev,
                messages: prev.messages.map((m) => (m.unread ? { ...m, unread: false } : m)),
              }));
            }}
            onAnswerCall={(id) => {
              commitSave((prev) => ({
                ...prev,
                calls: prev.calls.map((c) => (c.id === id ? { ...c, type: 'completed' } : c)),
              }));
              showToast('Call connected — order details sent to Taxi app.');
            }}
            onClaimMission={(id) => {
              const m = saveRef.current.missions.find((x) => x.id === id);
              if (!m || !m.completed || m.claimed) return;
              commitSave((prev) => ({
                ...prev,
                moneyUzs: prev.moneyUzs + m.rewardUzs,
                transactions: addTx(prev, `Mission: ${m.title}`, m.rewardUzs),
                missions: prev.missions.map((x) => (x.id === id ? { ...x, claimed: true } : x)),
              }));
              showToast(`Reward claimed: +${formatUzs(m.rewardUzs)}!`);
            }}
            onBuyProperty={handleBuyProperty}
            onSetTimeOfDay={(t: TimeOfDay) => engineRef.current?.setTimeOfDay(t)}
            onSetWeather={(w: WeatherMode) => engineRef.current?.setWeather(w)}
            onSetGraphicsQuality={handleSetGraphicsQuality}
            onSetTransmission={handleChangeTransmission}
            onUpdateControlSettings={handleUpdateControlSettings}
            onStartCustomizeLayout={() => {
              setShowTouch(true);
              setCustomizeMode(true);
            }}
            onToggleMute={handleToggleMute}
            onResetSave={handleResetSave}
          />
        </>
      )}

      {/* OPEN GARAGE SHOWROOM */}
      {!showWebsite && mode === 'garage' && (
        <GarageModal
          selectedCarId={previewCarId}
          selectedPaintId={activePaintId}
          plate={activePlate}
          transmission={save.transmission}
          moneyUzs={save.moneyUzs}
          ownedCars={save.ownedCars}
          upgrades={activeUpgrades}
          health={hud.health}
          damage={hud.damage}
          onRepairCar={handleRepairCar}
          onSelectCar={handleSelectGarageCar}
          onBuyCar={handleBuyCar}
          onUpgrade={handleUpgrade}
          onSelectPaint={handleSelectPaint}
          onChangePlate={handleChangePlate}
          onChangeTransmission={handleChangeTransmission}
          onClose={handleCloseGarage}
        />
      )}

      {/* PAUSE MODAL */}
      {!showWebsite && mode === 'paused' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ background: 'rgba(6, 10, 16, 0.72)' }}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-white/15 p-6 text-white shadow-2xl"
            style={{ background: 'rgba(13, 20, 30, 0.96)' }}
          >
            <h2 className="font-display text-2xl font-bold tracking-tight">Paused</h2>
            <p className="text-xs text-slate-400 mt-1">
              {CARS_BY_ID[save.selectedCarId].name} · {hud.districtName}, {hud.regionName}
            </p>
            <div className="mt-2 text-xs font-mono-hud text-emerald-400 font-bold">
              {formatUzs(save.moneyUzs)} · ★ {save.rating.toFixed(1)}
            </div>

            <div className="flex flex-col gap-2.5 mt-4">
              <button
                onClick={() => {
                  engineRef.current?.setMode('playing');
                  setMode('playing');
                }}
                className="h-11 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume
              </button>
              <button
                onClick={() => {
                  engineRef.current?.setMode('playing');
                  setMode('playing');
                  handleOpenPhone('home');
                }}
                className="h-11 rounded-lg border border-sky-400/40 bg-sky-600/30 hover:bg-sky-600/45 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <SmartphoneIcon className="w-4 h-4 text-sky-300" />
                Open Smartphone
              </button>
              <button
                onClick={handleOpenGarage}
                className="h-11 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Car className="w-4 h-4 text-sky-400" />
                Open Garage
              </button>
              <button
                onClick={() => {
                  engineRef.current?.teleportTo(NORIN_SPAWN.x, NORIN_SPAWN.z, NORIN_SPAWN.yaw);
                  engineRef.current?.setMode('playing');
                  setMode('playing');
                }}
                className="h-11 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Return to Norin District
              </button>
              <button
                onClick={() => {
                  setPhoneOpen(false);
                  setShowWebsite(true);
                  setMode('title');
                }}
                className="h-10 rounded-lg text-slate-300 hover:text-amber-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                Saytga qaytish
              </button>
              <button
                onClick={() => {
                  engineRef.current?.setMode('title');
                  setMode('title');
                }}
                className="h-9 rounded-lg text-slate-400 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
                Title Screen
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-2 gap-y-1 text-[11px] text-slate-400">
              <span>WASD / Arrows</span><span className="text-right text-slate-200">Drive / Walk</span>
              <span>Shift / C / Space</span><span className="text-right text-slate-200">Run / Crouch / Jump</span>
              <span>F · E</span><span className="text-right text-slate-200">Exit/Enter · Interact</span>
              <span>P / Tab</span><span className="text-right text-slate-200">Phone &amp; Multiplayer</span>
              <span>L · Z / X · C</span><span className="text-right text-slate-200">Lights &amp; Signals</span>
              <span>H · V · G</span><span className="text-right text-slate-200">Horn, Cam &amp; Garage</span>
            </div>
          </div>
        </div>
      )}

      {/* Transient Toast Notification */}
      {toast && (
        <div
          style={{ background: 'rgba(10, 16, 24, 0.94)' }}
          className="fixed top-28 sm:top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl border border-sky-400/50 text-white text-xs font-semibold shadow-2xl pointer-events-none max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
