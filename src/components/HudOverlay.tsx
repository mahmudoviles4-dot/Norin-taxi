import {
  AlertTriangle,
  Car,
  ChevronLeft,
  ChevronRight,
  CloudFog,
  CloudRain,
  DoorOpen,
  Hand,
  Lightbulb,
  Moon,
  Navigation,
  Pause,
  Smartphone,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot, IndicatorState, TimeOfDay, WeatherMode } from '../game/types';
import { CARS_BY_ID } from '../game/carsData';
import { formatUzs } from '../game/uzbekistanMap';
import { Minimap } from './Minimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  moneyUzs: number;
  rating: number;
  phoneBadge: number;
  mpRoomCode: string | null;
  mpOnlineCount: number;
  muted: boolean;
  showTouchControls: boolean;
  onOpenGarage: () => void;
  onOpenPhone: () => void;
  onOpenOnline: () => void;
  onOpenMap: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onSetTimeOfDay: (t: TimeOfDay) => void;
  onCycleWeather: () => void;
  onToggleTouch: () => void;
  onPause: () => void;
  onToggleLights: () => void;
  onSetIndicator: (s: IndicatorState) => void;
  onToggleTransmission: () => void;
  onEnterExit: () => void;
  onInteract: () => void;
}

const WEATHER_LABELS: Record<WeatherMode, string> = {
  clear: 'Clear',
  rain: 'Rain',
  fog: 'Fog',
};

export function HudOverlay({
  hud,
  moneyUzs,
  rating,
  phoneBadge,
  mpRoomCode,
  mpOnlineCount,
  muted,
  showTouchControls,
  onOpenGarage,
  onOpenPhone,
  onOpenOnline,
  onOpenMap,
  onToggleMute,
  onCycleCamera,
  onSetTimeOfDay,
  onCycleWeather,
  onToggleTouch,
  onPause,
  onToggleLights,
  onSetIndicator,
  onToggleTransmission,
  onEnterExit,
  onInteract,
}: HudOverlayProps) {
  const spec = CARS_BY_ID[hud.carId];
  const rpmPct = Math.min(100, (hud.rpm / Math.max(1, hud.redlineRpm)) * 100);
  const nextTime: TimeOfDay =
    hud.timeOfDay === 'sunrise'
      ? 'day'
      : hud.timeOfDay === 'day'
        ? 'sunset'
        : hud.timeOfDay === 'sunset'
          ? 'night'
          : 'sunrise';
  const leftActive = hud.indicatorBlinkOn && (hud.indicators === 'left' || hud.indicators === 'hazard');
  const rightActive = hud.indicatorBlinkOn && (hud.indicators === 'right' || hud.indicators === 'hazard');
  const cleanPct = Math.max(0, Math.round(100 - hud.dirt));

  const panelBg = { background: 'rgba(10, 16, 24, 0.86)' };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5 pointer-events-auto">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={onOpenGarage}
              style={panelBg}
              className="h-9 px-2.5 rounded-lg border border-white/15 text-white hover:bg-white/15 flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Car className="w-4 h-4 text-sky-400" />
              <span className="hidden sm:inline">Garage</span>
            </button>

            <button
              onClick={onOpenPhone}
              className="relative h-9 px-2.5 rounded-lg border border-sky-400/50 bg-sky-600/90 hover:bg-sky-500 text-white flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shadow-md"
              aria-label="Open smartphone"
            >
              <Smartphone className="w-4 h-4" />
              <span className="hidden sm:inline">Phone</span>
              {phoneBadge > 0 && (
                <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {phoneBadge}
                </span>
              )}
            </button>

            <button
              onClick={onOpenOnline}
              style={panelBg}
              className={`h-9 px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mpRoomCode
                  ? 'border-cyan-400/60 text-cyan-300'
                  : 'border-white/15 text-slate-200 hover:bg-white/15'
              }`}
              aria-label="Online multiplayer"
            >
              <Users className="w-4 h-4" />
              <span>{mpRoomCode ? `${mpRoomCode} · ${mpOnlineCount}` : 'Online'}</span>
            </button>

            <button
              onClick={() => onSetTimeOfDay(nextTime)}
              style={panelBg}
              className="w-9 h-9 rounded-lg border border-white/15 text-slate-200 hover:bg-white/15 flex items-center justify-center transition-colors"
              aria-label="Toggle time of day"
              title={`Time: ${hud.timeOfDay}`}
            >
              {hud.timeOfDay === 'sunrise' && <Sunrise className="w-4 h-4 text-amber-200" />}
              {hud.timeOfDay === 'day' && <Sun className="w-4 h-4 text-amber-300" />}
              {hud.timeOfDay === 'sunset' && <Sunset className="w-4 h-4 text-orange-400" />}
              {hud.timeOfDay === 'night' && <Moon className="w-4 h-4 text-sky-300" />}
            </button>

            <button
              onClick={onCycleWeather}
              style={panelBg}
              className="h-9 px-2 rounded-lg border border-white/15 text-slate-200 hover:bg-white/15 flex items-center gap-1 text-[11px] font-medium transition-colors"
              aria-label="Toggle weather"
              title={`Weather: ${WEATHER_LABELS[hud.weather]}`}
            >
              {hud.weather === 'clear' && <Sun className="w-3.5 h-3.5 text-amber-300" />}
              {hud.weather === 'rain' && <CloudRain className="w-3.5 h-3.5 text-sky-300" />}
              {hud.weather === 'fog' && <CloudFog className="w-3.5 h-3.5 text-slate-300" />}
              <span className="hidden md:inline">{WEATHER_LABELS[hud.weather]}</span>
            </button>

            <button
              onClick={onToggleMute}
              style={panelBg}
              className="w-9 h-9 rounded-lg border border-white/15 text-slate-200 hover:bg-white/15 flex items-center justify-center transition-colors"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>

            <button
              onClick={onToggleTouch}
              style={panelBg}
              className={`h-9 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center transition-colors ${
                showTouchControls
                  ? 'border-sky-400 text-sky-300'
                  : 'border-white/15 text-slate-300 hover:bg-white/15'
              }`}
              aria-label="Toggle touchscreen controls"
            >
              {showTouchControls ? 'Touch' : 'Keys'}
            </button>

            <button
              onClick={onPause}
              style={panelBg}
              className="w-9 h-9 rounded-lg border border-white/15 text-slate-200 hover:bg-white/15 flex items-center justify-center transition-colors"
              aria-label="Pause"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Driver Economy + Quality Strip */}
          <div
            style={panelBg}
            className="inline-flex self-start items-center gap-2 px-3 py-1 rounded-lg border border-white/12 text-xs shadow-md"
          >
            <span className="font-mono-hud font-bold text-emerald-400">{formatUzs(moneyUzs)}</span>
            <span className="w-px h-3.5 bg-white/15" />
            <span className="flex items-center gap-1 text-amber-300 font-mono-hud font-semibold">
              <Star className="w-3 h-3 fill-amber-300" />
              {rating.toFixed(1)}
            </span>
            <span className="hidden sm:inline w-px h-3.5 bg-white/15" />
            <span className="hidden sm:inline text-[10px] font-mono-hud text-slate-400 uppercase">
              {hud.graphicsQuality} · {hud.fps} FPS
            </span>
          </div>
        </div>

        <Minimap
          player={hud.playerPos}
          traffic={hud.traffic}
          remotePlayers={hud.remotePlayers}
          districtName={hud.districtName}
          regionName={hud.regionName}
          gpsTarget={hud.gpsTarget}
          onOpenMap={onOpenMap}
        />
      </div>

      {/* Center-Top Active Job Objective Banner */}
      {hud.activeJob && (
        <div className="fixed top-14 sm:top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-auto max-w-[92vw]">
          <button
            onClick={onOpenMap}
            style={{ background: 'rgba(10, 16, 24, 0.90)' }}
            className="px-3.5 py-2 rounded-xl border border-amber-400/60 shadow-xl flex items-center gap-3 text-left"
          >
            <Navigation className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <span>
                  {hud.activeJob.kind === 'taxi'
                    ? hud.activeJob.stage === 'to_pickup'
                      ? 'Pickup Passenger'
                      : 'Drop Off Passenger'
                    : hud.activeJob.stage === 'to_pickup'
                      ? 'Pick Up Cargo'
                      : 'Deliver Cargo'}
                </span>
                {hud.activeJob.kind === 'delivery' &&
                  hud.activeJob.stage === 'to_dropoff' &&
                  hud.activeJob.timeLeftSec !== undefined && (
                    <span className="font-mono-hud text-orange-300">
                      {Math.ceil(hud.activeJob.timeLeftSec)}s
                    </span>
                  )}
              </div>
              <div className="text-xs font-semibold text-white truncate max-w-[200px] sm:max-w-[260px]">
                {hud.activeJob.stage === 'to_pickup'
                  ? hud.activeJob.pickupName
                  : hud.activeJob.dropoffName}
                {hud.gpsTarget ? ` · ${hud.gpsTarget.distanceM} m` : ''}
              </div>
            </div>
            <div className="text-[11px] font-mono-hud font-bold text-emerald-400 whitespace-nowrap pl-2 border-l border-white/15">
              +{Math.round(hud.activeJob.payUzs / 1000)}k
            </div>
          </button>
        </div>
      )}

      {/* Contextual Action Button */}
      {hud.interactPrompt && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto ${
            showTouchControls ? 'bottom-44 sm:bottom-24' : 'bottom-20'
          }`}
        >
          <button
            onClick={onInteract}
            className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-display font-bold text-xs sm:text-sm flex items-center gap-2 shadow-2xl border border-amber-200 whitespace-nowrap transition-transform"
          >
            <Hand className="w-4 h-4" />
            <span>{hud.interactPrompt.label}</span>
            {hud.interactPrompt.costUzs !== undefined && (
              <span className="font-mono-hud text-[11px] bg-slate-950/15 px-1.5 py-0.5 rounded">
                {formatUzs(hud.interactPrompt.costUzs)}
              </span>
            )}
            <span className="hidden sm:inline text-[10px] opacity-75 font-mono-hud">[E]</span>
          </button>
        </div>
      )}

      {/* Bottom Row */}
      <div className={`flex items-end justify-between gap-2 ${showTouchControls ? 'mb-[155px] sm:mb-0' : ''}`}>
        {!showTouchControls && (
          <div
            style={panelBg}
            className="pointer-events-auto flex items-center gap-1 p-1 rounded-lg border border-white/15"
          >
            <button
              onClick={onEnterExit}
              className="h-9 px-2.5 rounded-md flex items-center gap-1.5 text-[11px] font-semibold text-sky-300 hover:bg-white/10 transition-colors"
              aria-label={hud.isWalking ? 'Enter car' : 'Exit car'}
            >
              <DoorOpen className="w-4 h-4" />
              <span>{hud.isWalking ? 'Enter [F]' : 'Exit [F]'}</span>
            </button>
            <div className="w-px h-6 bg-white/15 mx-0.5" />
            <button
              onClick={() => onSetIndicator('left')}
              className={`w-8 h-9 rounded-md flex items-center justify-center transition-colors ${
                leftActive ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'
              }`}
              aria-label="Left indicator"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onSetIndicator('hazard')}
              className={`w-8 h-9 rounded-md flex items-center justify-center transition-colors ${
                hud.indicators === 'hazard' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
              }`}
              aria-label="Hazard lights"
            >
              <AlertTriangle className="w-4 h-4" />
            </button>
            <button
              onClick={() => onSetIndicator('right')}
              className={`w-8 h-9 rounded-md flex items-center justify-center transition-colors ${
                rightActive ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'
              }`}
              aria-label="Right indicator"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="w-px h-6 bg-white/15 mx-0.5" />
            <button
              onClick={onToggleLights}
              className={`w-8 h-9 rounded-md flex items-center justify-center transition-colors ${
                hud.headlights ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'
              }`}
              aria-label="Headlights"
            >
              <Lightbulb className="w-4 h-4" />
            </button>
            <button
              onClick={onCycleCamera}
              className="h-9 px-2 rounded-md text-[11px] font-medium text-slate-200 hover:bg-white/10 transition-colors"
              aria-label="Switch camera"
            >
              Cam
            </button>
            <button
              onClick={onToggleTransmission}
              className="h-9 px-2 rounded-md text-[11px] font-mono-hud font-bold text-amber-300 hover:bg-white/10 transition-colors whitespace-nowrap"
              aria-label="Toggle Automatic or Manual"
            >
              {hud.transmission === 'auto' ? 'AT' : 'MT'}
            </button>
          </div>
        )}

        {/* Speedometer / Gauges / On-Foot Cluster */}
        <div
          style={panelBg}
          className={`px-3 py-2 rounded-xl border border-white/15 text-white shadow-xl ${
            showTouchControls ? 'ml-auto min-w-[154px] sm:min-w-[198px]' : 'min-w-[206px]'
          }`}
        >
          {hud.isWalking ? (
            <div className="flex items-center justify-between gap-3 py-1">
              <div>
                <div className="font-display text-sm font-bold text-sky-300">
                  {hud.isCrouching ? 'CROUCH' : hud.isSprinting ? 'SPRINT' : 'ON FOOT'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {showTouchControls ? 'Joystick · Run · Jump' : 'Shift Run · C Crouch · Space Jump'}
                </div>
              </div>
              <span className="text-[10px] font-mono-hud text-emerald-400">
                F {Math.round(hud.fuel)}%
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-end justify-between gap-3">
                <div className="flex items-baseline gap-1">
                  <span className="font-mono-hud text-2xl sm:text-3xl font-bold leading-none tracking-tight">
                    {String(hud.speedKmh).padStart(3, '0')}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase">km/h</span>
                </div>
                <div className="flex flex-col items-end">
                  <span
                    className={`font-display text-lg font-bold leading-none ${
                      hud.gearLabel === 'R' ? 'text-red-400' : 'text-amber-300'
                    }`}
                  >
                    {hud.gearLabel}
                  </span>
                  <span className="text-[9px] text-slate-400 font-medium uppercase">
                    {hud.transmission === 'auto' ? 'AUTO' : 'MAN'}
                  </span>
                </div>
              </div>

              <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${rpmPct}%`,
                    background: rpmPct > 84 ? '#ef4444' : rpmPct > 65 ? '#f59e0b' : '#38bdf8',
                  }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono-hud">
                <span className={hud.fuel < 20 ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                  F {Math.round(hud.fuel)}%
                </span>
                <span
                  className={
                    hud.health < 45
                      ? 'text-red-400 font-bold'
                      : hud.health < 78
                        ? 'text-amber-300 font-bold'
                        : 'text-sky-300'
                  }
                >
                  HP {Math.round(hud.health)}%
                </span>
                <span className={cleanPct < 45 ? 'text-amber-300' : 'text-slate-300'}>
                  C {cleanPct}%
                </span>
              </div>

              {(() => {
                const d = hud.damage;
                const tags: Array<{ label: string; severe: boolean }> = [];
                if (d.engine > 0.25) tags.push({ label: 'ENG', severe: d.engine > 0.58 });
                if (d.front > 0.22) tags.push({ label: 'FRONT', severe: d.front > 0.6 });
                if (d.rear > 0.22) tags.push({ label: 'REAR', severe: d.rear > 0.6 });
                if (d.left > 0.22 || d.right > 0.22) {
                  tags.push({ label: 'SIDE', severe: Math.max(d.left, d.right) > 0.6 });
                }
                if (d.windshield > 0.2) tags.push({ label: 'GLASS', severe: d.windshield > 0.6 });
                if (
                  d.headlightLeftBroken ||
                  d.headlightRightBroken ||
                  d.taillightLeftBroken ||
                  d.taillightRightBroken
                ) {
                  tags.push({ label: 'LIGHT', severe: false });
                }
                if (tags.length === 0) return null;
                return (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {tags.map((t) => (
                      <span
                        key={t.label}
                        className={`px-1 py-px rounded text-[8px] font-mono-hud font-bold tracking-wide leading-tight ${
                          t.severe
                            ? 'bg-red-500/25 text-red-300 border border-red-400/50'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                        }`}
                      >
                        {t.label}
                      </span>
                    ))}
                  </div>
                );
              })()}

              <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
                <span className="truncate max-w-[96px] text-slate-200 font-medium">
                  {spec.name.replace('Chevrolet ', '').replace('Daewoo ', '')}
                </span>
                <span className="font-mono-hud">{hud.odometerKm.toFixed(1)} km</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
