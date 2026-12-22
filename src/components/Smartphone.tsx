import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Car,
  Check,
  CloudFog,
  CloudRain,
  Compass,
  Copy,
  Landmark,
  Map as MapIcon,
  MessageSquare,
  Moon,
  Move,
  Navigation,
  Package,
  Phone,
  Send,
  Settings,
  Sun,
  Sunrise,
  Sunset,
  Target,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ActiveJob,
  BankTx,
  ControlScheme,
  ControlSettings,
  DeliveryOrder,
  GraphicsQuality,
  MissionProgress,
  MpChatMessage,
  MpConnectionStatus,
  PhoneAppId,
  PhoneCallLog,
  PhoneMessage,
  RemotePlayerState,
  TaxiOrder,
  TimeOfDay,
  TransmissionMode,
  WeatherMode,
} from '../game/types';
import { CARS_BY_ID } from '../game/carsData';
import {
  EXTRA_VILLAGES,
  formatUzs,
  MAP_LOCATIONS,
  NORIN_SPAWN,
  PROPERTIES,
  UZ_ROAD_SEGMENTS,
  UZBEKISTAN_REGIONS,
} from '../game/uzbekistanMap';

interface SmartphoneProps {
  open: boolean;
  onClose: () => void;
  initialApp?: PhoneAppId;
  playerName: string;
  moneyUzs: number;
  rating: number;
  ownedCarsCount: number;
  ownedProperties: string[];
  playerPos: { x: number; z: number };
  activeJob: ActiveJob | null;
  taxiOrders: TaxiOrder[];
  deliveryOrders: DeliveryOrder[];
  messages: PhoneMessage[];
  calls: PhoneCallLog[];
  transactions: BankTx[];
  missions: MissionProgress[];
  gpsTarget: { x: number; z: number; label: string; distanceM: number } | null;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  graphicsQuality: GraphicsQuality;
  transmission: TransmissionMode;
  controlSettings: ControlSettings;
  muted: boolean;
  // Multiplayer props
  mpStatus: MpConnectionStatus;
  mpRoomCode: string | null;
  mpError: string | null;
  mpPlayers: RemotePlayerState[];
  mpChat: MpChatMessage[];
  onChangePlayerName: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
  // Actions
  onAcceptTaxi: (order: TaxiOrder) => void;
  onRejectTaxi: (id: string) => void;
  onRefreshTaxi: () => void;
  onAcceptDelivery: (order: DeliveryOrder) => void;
  onRejectDelivery: (id: string) => void;
  onRefreshDelivery: () => void;
  onCancelJob: () => void;
  onSetWaypoint: (wp: { x: number; z: number; label: string } | null) => void;
  onFastTravel: (x: number, z: number, label: string) => void;
  onMarkMessagesRead: () => void;
  onAnswerCall: (id: string) => void;
  onClaimMission: (id: string) => void;
  onBuyProperty: (id: string) => void;
  onSetTimeOfDay: (t: TimeOfDay) => void;
  onSetWeather: (w: WeatherMode) => void;
  onSetGraphicsQuality: (q: GraphicsQuality) => void;
  onSetTransmission: (m: TransmissionMode) => void;
  onUpdateControlSettings: (patch: Partial<ControlSettings>) => void;
  onStartCustomizeLayout: () => void;
  onToggleMute: () => void;
  onResetSave: () => void;
}

export function Smartphone(props: SmartphoneProps) {
  const [app, setApp] = useState<PhoneAppId>(props.initialApp || 'home');
  const [roomInput, setRoomInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (props.open) {
      const target = props.initialApp || 'home';
      setApp(target);
      if (target === 'messages') props.onMarkMessagesRead();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.open, props.initialApp]);

  if (!props.open) return null;

  const unreadMsg = props.messages.filter((m) => m.unread).length;
  const claimableMissions = props.missions.filter((m) => m.completed && !m.claimed).length;
  const clockStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const openApp = (id: PhoneAppId) => {
    setApp(id);
    if (id === 'messages') props.onMarkMessagesRead();
  };

  const handleCopyCode = () => {
    if (!props.mpRoomCode) return;
    navigator.clipboard?.writeText(props.mpRoomCode).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleSendChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    props.onSendChat(chatInput.trim());
    setChatInput('');
  };

  const AppHeader = ({ title }: { title: string }) => (
    <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/10 bg-slate-900">
      <button
        onClick={() => setApp('home')}
        className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white"
        aria-label="Back to home"
      >
        <ArrowLeft className="w-4 h-4" />
      </button>
      <span className="font-display font-bold text-sm text-white">{title}</span>
      <button
        onClick={props.onClose}
        className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-slate-300"
        aria-label="Close phone"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  const mapX = (wx: number) => ((wx + 1200) / 2400) * 300;
  const mapY = (wz: number) => ((wz + 790) / 1580) * 195;

  const mpStatusBadge = () => {
    if (props.mpStatus === 'connected' && props.mpRoomCode) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
          <Wifi className="w-3 h-3" /> Online ({props.mpPlayers.length + 1})
        </span>
      );
    }
    if (props.mpStatus === 'connecting' || props.mpStatus === 'reconnecting') {
      return <span className="text-[10px] font-semibold text-amber-300 capitalize">{props.mpStatus}...</span>;
    }
    if (props.mpStatus === 'error') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-400">
          <WifiOff className="w-3 h-3" /> Error
        </span>
      );
    }
    return <span className="text-[10px] text-slate-400">Offline</span>;
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 bg-black/55">
      <div className="w-full max-w-[366px] h-[630px] max-h-[92vh] rounded-[28px] border-[4px] border-slate-700 bg-slate-950 text-white shadow-2xl flex flex-col overflow-hidden">
        {/* Android Status Bar */}
        <div className="flex items-center justify-between px-5 py-1.5 bg-slate-900 text-[10px] font-mono-hud text-slate-300">
          <span>{clockStr}</span>
          <span className="font-sans font-semibold text-sky-400">UZMOBILE 5G</span>
          <span>94%</span>
        </div>

        {/* HOME SCREEN */}
        {app === 'home' && (
          <div className="flex-1 flex flex-col p-4 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 overflow-y-auto garage-scroll">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[11px] text-slate-400">Driver Balance</div>
                <div className="font-mono-hud text-lg font-bold text-emerald-400">
                  {formatUzs(props.moneyUzs)}
                </div>
              </div>
              <button
                onClick={props.onClose}
                className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white"
                aria-label="Close smartphone"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {props.activeJob && (
              <button
                onClick={() => openApp('gps')}
                className="mb-3 p-2.5 rounded-xl border border-amber-400/50 bg-amber-500/15 text-left"
              >
                <div className="text-[10px] text-amber-300 font-semibold uppercase">
                  Active {props.activeJob.kind === 'taxi' ? 'Taxi Ride' : 'Delivery'}
                </div>
                <div className="text-xs font-bold text-white mt-0.5 truncate">
                  {props.activeJob.stage === 'to_pickup'
                    ? `Pickup: ${props.activeJob.pickupName}`
                    : `Dropoff: ${props.activeJob.dropoffName}`}
                </div>
              </button>
            )}

            <div className="grid grid-cols-3 gap-2.5 mt-1">
              {[
                { id: 'taxi', label: 'Taxi', icon: Car, bg: 'bg-amber-500', badge: props.taxiOrders.length },
                { id: 'delivery', label: 'Delivery', icon: Package, bg: 'bg-orange-500', badge: props.deliveryOrders.length },
                { id: 'multiplayer', label: 'Online', icon: Users, bg: 'bg-cyan-600', badge: props.mpRoomCode ? props.mpPlayers.length + 1 : 0 },
                { id: 'gps', label: 'GPS', icon: Navigation, bg: 'bg-sky-500', badge: 0 },
                { id: 'map', label: 'UZ Map', icon: MapIcon, bg: 'bg-emerald-600', badge: 0 },
                { id: 'messages', label: 'Messages', icon: MessageSquare, bg: 'bg-blue-600', badge: unreadMsg },
                { id: 'calls', label: 'Calls', icon: Phone, bg: 'bg-green-600', badge: 0 },
                { id: 'bank', label: 'Bank', icon: Landmark, bg: 'bg-indigo-600', badge: 0 },
                { id: 'missions', label: 'Missions', icon: Target, bg: 'bg-rose-600', badge: claimableMissions },
                { id: 'settings', label: 'Settings', icon: Settings, bg: 'bg-slate-600', badge: 0 },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => openApp(item.id as PhoneAppId)}
                    className="relative flex flex-col items-center gap-1.5 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all"
                  >
                    <div className={`w-11 h-11 rounded-2xl ${item.bg} flex items-center justify-center shadow-lg text-white`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-200">{item.label}</span>
                    {item.badge > 0 && (
                      <span className="absolute top-1.5 right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-auto pt-3 text-center text-[11px] text-slate-400">
              Rating ★ {props.rating.toFixed(1)} · Cars {props.ownedCarsCount} · Homes {props.ownedProperties.length}
            </div>
          </div>
        )}

        {/* ONLINE MULTIPLAYER APP */}
        {app === 'multiplayer' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Online Multiplayer" />
            <div className="flex-1 overflow-y-auto p-3 space-y-3 garage-scroll">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">Driver Name</span>
                  {mpStatusBadge()}
                </div>
                <input
                  type="text"
                  maxLength={18}
                  value={props.playerName}
                  onChange={(e) => props.onChangePlayerName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                  placeholder="Enter your name..."
                />
                {props.mpError && (
                  <div className="text-[11px] text-red-400">{props.mpError}</div>
                )}
              </div>

              {!props.mpRoomCode ? (
                <div className="space-y-2.5">
                  <button
                    onClick={props.onCreateRoom}
                    className="w-full h-11 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm shadow-lg"
                  >
                    Create Online Room
                  </button>
                  <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                    <div className="text-xs font-semibold text-slate-200">Join with Room Code</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={roomInput}
                        onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                        placeholder="E.G. AB12C"
                        className="flex-1 h-9 px-3 rounded-lg bg-slate-900 border border-white/15 text-xs font-mono-hud uppercase tracking-wider text-white focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        onClick={() => {
                          if (roomInput.trim().length >= 3) props.onJoinRoom(roomInput.trim());
                        }}
                        className="px-4 h-9 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                      >
                        Join
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed px-1">
                    Share your room code with friends to drive around Uzbekistan together with live synced cars, headlights, walking, and room chat.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Active Room Header */}
                  <div className="p-3 rounded-xl border border-cyan-400/50 bg-cyan-500/10 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-cyan-300 font-semibold">Room Code</div>
                      <div className="font-mono-hud text-xl font-bold text-white tracking-widest">
                        {props.mpRoomCode}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={handleCopyCode}
                        className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        onClick={props.onLeaveRoom}
                        className="h-9 px-2.5 rounded-lg bg-red-500/20 border border-red-400/40 text-red-300 text-xs font-semibold"
                      >
                        Leave
                      </button>
                    </div>
                  </div>

                  {/* Players List */}
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-300">
                      Drivers in Room ({props.mpPlayers.length + 1})
                    </div>
                    <div className="flex items-center justify-between text-xs py-1 px-2 rounded bg-cyan-500/15">
                      <span className="font-semibold text-cyan-200">{props.playerName} (You)</span>
                      <span className="text-[10px] text-slate-300">Host/Player</span>
                    </div>
                    {props.mpPlayers.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs py-1 px-2 rounded bg-white/5">
                        <span className="font-medium text-white truncate max-w-[140px]">{p.name}</span>
                        <span className="text-[10px] text-slate-400">
                          {p.isWalking ? 'Walking' : (CARS_BY_ID[p.carId]?.name || p.carId).replace('Chevrolet ', '')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Real-Time Chat */}
                  <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex flex-col gap-2">
                    <div className="text-[11px] font-semibold text-slate-300">Room Chat</div>
                    <div className="max-h-[160px] min-h-[85px] overflow-y-auto space-y-1.5 pr-1 garage-scroll">
                      {props.mpChat.length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic py-2">No messages yet. Say salom!</div>
                      ) : (
                        props.mpChat.map((m) => (
                          <div key={m.id} className="text-[11px] leading-snug">
                            <span className="font-bold text-cyan-300">{m.senderName}: </span>
                            <span className="text-slate-100">{m.text}</span>
                            <span className="text-[9px] text-slate-500 ml-1.5">{m.time}</span>
                          </div>
                        ))
                      )}
                    </div>
                    <form onSubmit={handleSendChatSubmit} className="flex gap-1.5">
                      <input
                        type="text"
                        maxLength={140}
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Message room..."
                        className="flex-1 h-9 px-2.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        type="submit"
                        className="w-9 h-9 rounded-lg bg-cyan-500 text-slate-950 flex items-center justify-center"
                        aria-label="Send chat"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAXI ORDERS APP */}
        {app === 'taxi' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Taxi Orders" />
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 garage-scroll">
              {props.activeJob?.kind === 'taxi' && (
                <div className="p-3 rounded-xl border border-amber-400/50 bg-amber-500/15 space-y-2">
                  <div className="text-xs font-bold text-amber-300">Active Ride · {props.activeJob.passengerName}</div>
                  <div className="text-xs text-white">
                    {props.activeJob.stage === 'to_pickup' ? 'Go to Pickup: ' : 'Drive to Dropoff: '}
                    <strong>{props.activeJob.stage === 'to_pickup' ? props.activeJob.pickupName : props.activeJob.dropoffName}</strong>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-emerald-400 font-mono-hud">{formatUzs(props.activeJob.payUzs)}</span>
                    <button onClick={props.onCancelJob} className="text-red-400 font-semibold">Cancel</button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Available Requests</span>
                <button onClick={props.onRefreshTaxi} className="text-xs text-sky-400 font-semibold">Refresh</button>
              </div>

              {props.taxiOrders.map((o) => (
                <div key={o.id} className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-white">
                      {o.isTutorial ? 'Tutorial · ' : ''}{o.passengerName}
                    </span>
                    <span className="font-mono-hud text-xs font-bold text-emerald-400">{formatUzs(o.fareUzs)}</span>
                  </div>
                  <div className="text-xs text-slate-300">
                    <div>From: <span className="text-white">{o.pickupName}</span></div>
                    <div>To: <span className="text-amber-300">{o.dropoffName}</span></div>
                    <div className="text-slate-400 mt-0.5">{o.distanceM} m · {o.regionLabel}</div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => {
                        props.onAcceptTaxi(o);
                        props.onClose();
                      }}
                      className="flex-1 h-9 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => props.onRejectTaxi(o.id)}
                      className="px-3 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DELIVERY ORDERS APP */}
        {app === 'delivery' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Delivery Jobs" />
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 garage-scroll">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Shops & Warehouses</span>
                <button onClick={props.onRefreshDelivery} className="text-xs text-orange-400 font-semibold">Refresh</button>
              </div>
              {props.deliveryOrders.map((d) => (
                <div key={d.id} className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-orange-300">{d.cargoLabel}</span>
                    <span className="font-mono-hud text-xs font-bold text-emerald-400">{formatUzs(d.payUzs)}</span>
                  </div>
                  <div className="text-xs text-slate-300">
                    <div>Pickup: <span className="text-white">{d.pickupName}</span></div>
                    <div>Deliver: <span className="text-amber-300">{d.dropoffName}</span></div>
                    <div className="text-slate-400 mt-0.5">{d.distanceM} m · Bonus +{formatUzs(d.bonusUzs)} ({d.timeLimitSec}s)</div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => {
                        props.onAcceptDelivery(d);
                        props.onClose();
                      }}
                      className="flex-1 h-9 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs"
                    >
                      Take Job
                    </button>
                    <button
                      onClick={() => props.onRejectDelivery(d.id)}
                      className="px-3 h-9 rounded-lg bg-white/10 text-slate-300 text-xs font-semibold"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GPS NAVIGATION APP */}
        {app === 'gps' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="GPS Navigation" />
            <div className="p-4 space-y-4 overflow-y-auto garage-scroll">
              {props.gpsTarget ? (
                <div className="p-4 rounded-2xl border border-sky-400/40 bg-sky-500/15 space-y-2">
                  <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold">
                    <Compass className="w-4 h-4" />
                    <span>Active Route</span>
                  </div>
                  <div className="font-display text-xl font-bold text-white">{props.gpsTarget.label}</div>
                  <div className="font-mono-hud text-2xl font-bold text-amber-300">
                    {props.gpsTarget.distanceM} m
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => {
                        props.onFastTravel(props.gpsTarget!.x, props.gpsTarget!.z - 6, props.gpsTarget!.label);
                        props.onClose();
                      }}
                      className="flex-1 h-9 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs"
                    >
                      Fast Travel
                    </button>
                    <button
                      onClick={() => props.onSetWaypoint(null)}
                      className="px-3 h-9 rounded-lg bg-white/10 text-slate-300 text-xs"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-6 text-slate-400 text-xs">
                  No GPS route selected. Accept a Taxi/Delivery job or tap a city on UZ Map.
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">Quick Norin & City Pins</div>
                {(
                  [
                    ['norin_school', 'Norin 1-Maktab'],
                    ['norin_bazaar', 'Norin Bozori'],
                    ['norin_fuel', 'AYOQSH Norin (Fuel)'],
                    ['norin_repair', 'Avto Servis (Repair)'],
                    ['norin_wash', 'Avtomoyka (Wash)'],
                    ['norin_garage', 'Norin Garage'],
                    ['city_tashkent', 'Toshkent · Chorsu'],
                    ['city_samarkand', 'Samarqand · Registon'],
                    ['city_bukhara', 'Buxoro · Poi Kalon'],
                    ['vil_qoqon', "Qo'qon Markazi"],
                  ] as Array<[string, string]>
                )
                  .reduce<Array<{ label: string; x: number; z: number }>>((acc, [id, label]) => {
                    const loc = MAP_LOCATIONS.find((l) => l.id === id);
                    if (loc) acc.push({ label, x: loc.x, z: loc.z });
                    return acc;
                  }, [])
                  .map((pin) => (
                  <button
                    key={pin.label}
                    onClick={() => {
                      props.onSetWaypoint(pin);
                      props.onClose();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-between text-xs text-white"
                  >
                    <span>{pin.label}</span>
                    <span className="text-sky-400">Navigate</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* INTERACTIVE MAP OF ALL 13 UZBEKISTAN REGIONS + NORIN */}
        {app === 'map' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Map of Uzbekistan" />
            <div className="p-3 flex-1 overflow-y-auto space-y-3 garage-scroll">
              <div className="rounded-xl border border-white/15 bg-slate-900 overflow-hidden">
                <svg viewBox="0 0 300 195" className="w-full h-auto block">
                  {UZ_ROAD_SEGMENTS.map((seg, i) => (
                    <line
                      key={i}
                      x1={mapX(seg.x1)}
                      y1={mapY(seg.z1)}
                      x2={mapX(seg.x2)}
                      y2={mapY(seg.z2)}
                      stroke="#475569"
                      strokeWidth={seg.kind === 'village' ? 1.2 : 2.2}
                    />
                  ))}
                  {EXTRA_VILLAGES.map((v) => (
                    <g
                      key={v.id}
                      onClick={() => {
                        props.onSetWaypoint({ x: v.x, z: v.z + 18, label: v.name });
                        props.onClose();
                      }}
                      className="cursor-pointer"
                    >
                      <circle cx={mapX(v.x)} cy={mapY(v.z)} r={2.3} fill="#94a3b8" opacity={0.85} />
                    </g>
                  ))}
                  {UZBEKISTAN_REGIONS.map((r) => (
                    <g
                      key={r.id}
                      onClick={() => {
                        const tx = r.id === 'norin' ? NORIN_SPAWN.x : r.x;
                        const tz = r.id === 'norin' ? NORIN_SPAWN.z : r.z + 22;
                        props.onSetWaypoint({ x: tx, z: tz, label: r.name });
                        props.onClose();
                      }}
                      className="cursor-pointer"
                    >
                      <circle cx={mapX(r.x)} cy={mapY(r.z)} r={r.id === 'norin' ? 6.5 : 4.5} fill={r.color} stroke="#0f172a" strokeWidth={1.2} />
                      <text
                        x={mapX(r.x)}
                        y={mapY(r.z) - 7}
                        fontSize={r.id === 'norin' ? '8' : '6.5'}
                        fill={r.id === 'norin' ? '#86efac' : '#f1f5f9'}
                        fontWeight={r.id === 'norin' ? '700' : '600'}
                        textAnchor="middle"
                      >
                        {r.id === 'karakalpakstan' ? 'Qoraqalp.' : r.id === 'norin' ? 'NORIN ★' : r.name}
                      </text>
                    </g>
                  ))}
                  {props.mpPlayers.map((rp) => (
                    <circle key={rp.id} cx={mapX(rp.x)} cy={mapY(rp.z)} r={3.8} fill="#22d3ee" stroke="#0f172a" strokeWidth={1} />
                  ))}
                  <circle cx={mapX(props.playerPos.x)} cy={mapY(props.playerPos.z)} r={4.5} fill="#fbbf24" stroke="#0f172a" strokeWidth={1.4} />
                </svg>
              </div>
              <div className="text-[11px] text-slate-400">
                Tap any region on the map to set GPS navigation, or Fast Travel below:
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {UZBEKISTAN_REGIONS.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      const tx = r.id === 'norin' ? NORIN_SPAWN.x : r.x;
                      const tz = r.id === 'norin' ? NORIN_SPAWN.z : r.z + 22;
                      props.onFastTravel(tx, tz, r.name);
                      props.onClose();
                    }}
                    className={`px-2 py-2 rounded-lg text-left text-[11px] border ${
                      r.id === 'norin'
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 font-semibold'
                        : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <div className="truncate">{r.name}</div>
                    <div className="text-[9px] text-slate-400 truncate">Go to {r.capital}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* MESSAGES APP */}
        {app === 'messages' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Messages" />
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 garage-scroll">
              {props.messages.map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-sky-300">{m.sender}</span>
                    <span className="text-[10px] text-slate-400">{m.time}</span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{m.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CALLS APP */}
        {app === 'calls' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Calls" />
            <div className="flex-1 overflow-y-auto p-3 space-y-2 garage-scroll">
              {props.calls.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">{c.caller}</div>
                    <div className="text-[11px] text-slate-400">{c.subtitle} · {c.time}</div>
                  </div>
                  <button
                    onClick={() => props.onAnswerCall(c.id)}
                    className={`h-9 px-3 rounded-lg text-xs font-bold ${
                      c.type === 'completed' ? 'bg-white/10 text-slate-400' : 'bg-emerald-500 text-slate-950'
                    }`}
                  >
                    {c.type === 'completed' ? 'Done' : 'Call'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BANK & PROPERTIES APP */}
        {app === 'bank' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Bank & Properties" />
            <div className="flex-1 overflow-y-auto p-3 space-y-3 garage-scroll">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-900">
                <div className="text-[11px] text-emerald-100">Uzbekistan Taxi Bank</div>
                <div className="font-mono-hud text-2xl font-bold text-white mt-1">{formatUzs(props.moneyUzs)}</div>
                <div className="text-xs text-emerald-100 mt-1">Driver Rating ★ {props.rating.toFixed(1)}</div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-1.5">Houses & Garages</div>
                <div className="space-y-1.5">
                  {PROPERTIES.map((prop) => {
                    const owned = props.ownedProperties.includes(prop.id);
                    return (
                      <div key={prop.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-white">{prop.name}</div>
                          <div className="text-[10px] text-slate-400">{prop.region}</div>
                        </div>
                        {owned ? (
                          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Owned</span>
                        ) : (
                          <button
                            onClick={() => props.onBuyProperty(prop.id)}
                            disabled={props.moneyUzs < prop.priceUzs}
                            className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-sky-500 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 whitespace-nowrap"
                          >
                            {Math.round(prop.priceUzs / 1_000_000)}M
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-1.5">Recent Transactions</div>
                <div className="space-y-1.5">
                  {props.transactions.slice(0, 8).map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between text-xs py-1 border-b border-white/5">
                      <span className="text-slate-300 truncate max-w-[175px]">{tx.label}</span>
                      <span className={`font-mono-hud font-semibold ${tx.amountUzs >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {tx.amountUzs >= 0 ? '+' : ''}{Math.round(tx.amountUzs / 1000)}k
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MISSIONS APP */}
        {app === 'missions' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Missions" />
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 garage-scroll">
              {props.missions.map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{m.title}</span>
                    <span className="text-xs font-mono-hud text-amber-300">+{Math.round(m.rewardUzs / 1_000_000)}M</span>
                  </div>
                  <p className="text-[11px] text-slate-300">{m.description}</p>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${Math.min(100, (m.progress / m.goal) * 100)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">{Math.min(m.progress, m.goal)} / {m.goal}</span>
                    {m.completed && !m.claimed ? (
                      <button
                        onClick={() => props.onClaimMission(m.id)}
                        className="px-3 py-1 rounded bg-emerald-500 text-slate-950 font-bold"
                      >
                        Claim Reward
                      </button>
                    ) : m.claimed ? (
                      <span className="text-emerald-400 font-semibold">Claimed</span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SETTINGS APP (Graphics Quality + Time + Weather + Gyro/Control Customization) */}
        {app === 'settings' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader title="Settings" />
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 garage-scroll">
              <div>
                <div className="text-[11px] text-slate-400 mb-1.5 font-semibold uppercase tracking-wide">Graphics Quality</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => props.onSetGraphicsQuality(q)}
                      className={`py-2 rounded-lg text-[11px] font-bold capitalize border ${
                        props.graphicsQuality === q
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-white/5 text-slate-200 border-white/10'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5 font-semibold uppercase tracking-wide">Time of Day</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {([['sunrise', Sunrise], ['day', Sun], ['sunset', Sunset], ['night', Moon]] as const).map(([id, Icon]) => (
                    <button
                      key={id}
                      onClick={() => props.onSetTimeOfDay(id)}
                      className={`py-2 rounded-lg text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 capitalize border ${
                        props.timeOfDay === id ? 'bg-sky-500 text-slate-950 border-sky-300' : 'bg-white/5 text-slate-200 border-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />{id}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5 font-semibold uppercase tracking-wide">Weather</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([['clear', Sun], ['rain', CloudRain], ['fog', CloudFog]] as const).map(([id, Icon]) => (
                    <button
                      key={id}
                      onClick={() => props.onSetWeather(id)}
                      className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 capitalize border ${
                        props.weather === id ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-white/5 text-slate-200 border-white/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />{id}
                    </button>
                  ))}
                </div>
              </div>

              {/* Steering & Controls Customization */}
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2.5">
                <div className="text-[11px] text-amber-300 font-semibold uppercase tracking-wide">Steering & Touch Controls</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([['wheel', 'Wheel'], ['buttons', 'Buttons'], ['gyro', 'Gyro']] as Array<[ControlScheme, string]>).map(([s, label]) => (
                    <button
                      key={s}
                      onClick={() => props.onUpdateControlSettings({ scheme: s })}
                      className={`py-2 rounded-lg text-xs font-bold border ${
                        props.controlSettings.scheme === s
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-900 text-slate-200 border-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {[
                  { label: 'Gyro Sensitivity', val: props.controlSettings.gyroSensitivity, min: 0.5, max: 2.5, step: 0.1, key: 'gyroSensitivity' as const },
                  { label: 'Steer Sensitivity', val: props.controlSettings.steerSensitivity, min: 0.5, max: 2.0, step: 0.1, key: 'steerSensitivity' as const },
                  { label: 'Wheel / Stick Size', val: props.controlSettings.wheelSize, min: 0.7, max: 1.4, step: 0.05, key: 'wheelSize' as const },
                  { label: 'Button Size', val: props.controlSettings.buttonSize, min: 0.75, max: 1.3, step: 0.05, key: 'buttonSize' as const },
                  { label: 'Control Opacity', val: props.controlSettings.opacity, min: 0.35, max: 1.0, step: 0.05, key: 'opacity' as const },
                ].map((sl) => (
                  <div key={sl.key} className="space-y-0.5">
                    <div className="flex justify-between text-[11px] text-slate-300">
                      <span>{sl.label}</span>
                      <span className="font-mono-hud text-amber-300">{Math.round(sl.val * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={sl.min}
                      max={sl.max}
                      step={sl.step}
                      value={sl.val}
                      onChange={(e) => props.onUpdateControlSettings({ [sl.key]: parseFloat(e.target.value) })}
                      className="w-full accent-amber-400 h-1.5"
                    />
                  </div>
                ))}

                <button
                  onClick={() => {
                    props.onClose();
                    props.onStartCustomizeLayout();
                  }}
                  className="w-full h-9 rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Move className="w-3.5 h-3.5" />
                  Customize Button Positions
                </button>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1.5 font-semibold uppercase tracking-wide">Gearbox</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['auto', 'manual'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => props.onSetTransmission(m)}
                      className={`py-2 rounded-lg text-xs font-semibold border ${
                        props.transmission === m ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-white/5 text-slate-200 border-white/10'
                      }`}
                    >
                      {m === 'auto' ? 'Automatic' : 'Manual'}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={props.onToggleMute}
                className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center gap-2 text-xs font-semibold"
              >
                {props.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                {props.muted ? 'Sound Muted' : 'Sound Enabled'}
              </button>

              <button
                onClick={props.onResetSave}
                className="w-full py-2 rounded-xl border border-red-500/40 text-red-300 text-xs font-semibold"
              >
                Reset Game Progress
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
