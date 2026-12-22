import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  DoorOpen,
  Footprints,
  Hand,
  Move,
  RotateCcw,
  Smartphone,
  Volume2,
} from 'lucide-react';
import { ControlOffset, ControlSettings, InputState, TransmissionMode } from '../game/types';
import { createDefaultControlSettings } from '../game/uzbekistanMap';

type OffsetKey = keyof ControlSettings['offsets'];

interface MobileControlsProps {
  visible: boolean;
  settings: ControlSettings;
  customizeMode: boolean;
  transmission: TransmissionMode;
  isWalking: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  hasInteract: boolean;
  phoneBadge: number;
  onInput: (partial: Partial<InputState>) => void;
  onShift: (delta: 1 | -1) => void;
  onEnterExit: () => void;
  onInteract: () => void;
  onOpenPhone: () => void;
  onCycleCamera: () => void;
  onUpdateSettings: (patch: Partial<ControlSettings>) => void;
  onExitCustomize: () => void;
}

type GyroStatus = 'idle' | 'needs_permission' | 'active' | 'unavailable';

interface DeviceOrientationEvtWithPerm extends EventTarget {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function MobileControls({
  visible,
  settings,
  customizeMode,
  transmission,
  isWalking,
  isCrouching,
  isSprinting,
  hasInteract,
  phoneBadge,
  onInput,
  onShift,
  onEnterExit,
  onInteract,
  onOpenPhone,
  onCycleCamera,
  onUpdateSettings,
  onExitCustomize,
}: MobileControlsProps) {
  const [wheelAngleDeg, setWheelAngleDeg] = useState(0);
  const [joyPos, setJoyPos] = useState({ x: 0, y: 0 });
  const [gyroStatus, setGyroStatus] = useState<GyroStatus>('idle');
  const [gyroTilt, setGyroTilt] = useState(0);

  const draggingWheelRef = useRef(false);
  const startAngleRef = useRef(0);
  const wheelElRef = useRef<HTMLDivElement | null>(null);

  const joyActiveRef = useRef(false);
  const joyElRef = useRef<HTMLDivElement | null>(null);

  const dragClusterRef = useRef<{
    key: OffsetKey;
    startX: number;
    startY: number;
    orig: ControlOffset;
  } | null>(null);

  // Gyroscope Steering Listener
  useEffect(() => {
    if (!visible || isWalking || settings.scheme !== 'gyro' || customizeMode) {
      return;
    }

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setGyroStatus('unavailable');
      return;
    }

    const DOE = window.DeviceOrientationEvent as unknown as DeviceOrientationEvtWithPerm;
    if (typeof DOE.requestPermission === 'function' && gyroStatus !== 'active') {
      setGyroStatus('needs_permission');
      return;
    }

    let gotReading = false;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma === null && e.beta === null) return;
      gotReading = true;
      setGyroStatus('active');

      const landscape = window.innerWidth > window.innerHeight;
      const orientAngle =
        typeof window.screen?.orientation?.angle === 'number'
          ? window.screen.orientation.angle
          : 0;

      // Positive raw tilt = tilt RIGHT; negate for engine steerAxis (+1 = LEFT)
      let tiltDeg = 0;
      if (landscape) {
        tiltDeg = orientAngle === 270 ? -(e.beta ?? 0) : (e.beta ?? 0);
      } else {
        tiltDeg = e.gamma ?? 0;
      }

      // Small deadzone for comfortable neutral grip
      const dz = 2.5;
      const adj = Math.abs(tiltDeg) < dz ? 0 : tiltDeg - Math.sign(tiltDeg) * dz;
      const norm = Math.max(-1, Math.min(1, (adj / 28) * settings.gyroSensitivity));
      setGyroTilt(norm);
      onInput({ steerAxis: -norm });
    };

    window.addEventListener('deviceorientation', handleOrientation);
    const fallbackTimer = window.setTimeout(() => {
      if (!gotReading) setGyroStatus('unavailable');
    }, 1800);

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      window.clearTimeout(fallbackTimer);
      onInput({ steerAxis: 0 });
      setGyroTilt(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, isWalking, settings.scheme, settings.gyroSensitivity, customizeMode, gyroStatus === 'active']);

  const requestGyroPermission = async () => {
    try {
      const DOE = window.DeviceOrientationEvent as unknown as DeviceOrientationEvtWithPerm;
      if (typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission();
        if (res === 'granted') {
          setGyroStatus('active');
        } else {
          setGyroStatus('unavailable');
        }
      } else {
        setGyroStatus('active');
      }
    } catch {
      setGyroStatus('unavailable');
    }
  };

  if (!visible && !customizeMode) return null;

  const holdProps = (down: Partial<InputState>, up: Partial<InputState>) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (customizeMode) return;
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      onInput(down);
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (customizeMode) return;
      e.preventDefault();
      onInput(up);
    },
    onPointerCancel: () => {
      if (!customizeMode) onInput(up);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // Draggable layout cluster handlers
  const clusterDragProps = (key: OffsetKey) => {
    if (!customizeMode) return {};
    return {
      onPointerDown: (e: React.PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        dragClusterRef.current = {
          key,
          startX: e.clientX,
          startY: e.clientY,
          orig: { ...settings.offsets[key] },
        };
      },
      onPointerMove: (e: React.PointerEvent) => {
        const d = dragClusterRef.current;
        if (!d || d.key !== key) return;
        const nx = Math.max(-220, Math.min(220, Math.round(d.orig.x + (e.clientX - d.startX))));
        const ny = Math.max(-240, Math.min(120, Math.round(d.orig.y + (e.clientY - d.startY))));
        onUpdateSettings({
          offsets: { ...settings.offsets, [key]: { x: nx, y: ny } },
        });
      },
      onPointerUp: () => {
        dragClusterRef.current = null;
      },
      onPointerCancel: () => {
        dragClusterRef.current = null;
      },
    };
  };

  // Steering Wheel drag handlers
  const getPointerAngle = (clientX: number, clientY: number) => {
    const rect = wheelElRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleWheelDown = (e: React.PointerEvent) => {
    if (customizeMode) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    draggingWheelRef.current = true;
    startAngleRef.current = getPointerAngle(e.clientX, e.clientY);
  };

  const handleWheelMove = (e: React.PointerEvent) => {
    if (!draggingWheelRef.current || customizeMode) return;
    let delta = getPointerAngle(e.clientX, e.clientY) - startAngleRef.current;
    while (delta > 180) delta -= 360;
    while (delta < -180) delta += 360;
    const clamped = Math.max(-95, Math.min(95, delta));
    setWheelAngleDeg(clamped);
    onInput({ steerAxis: -clamped / 95 });
  };

  const handleWheelUp = () => {
    draggingWheelRef.current = false;
    setWheelAngleDeg(0);
    onInput({ steerAxis: 0 });
  };

  // On-foot Virtual Analog Joystick handlers
  const updateJoystick = (clientX: number, clientY: number) => {
    const rect = joyElRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const px = dx * scale;
    const py = dy * scale;
    setJoyPos({ x: px, y: py });
    onInput({
      moveX: px / maxR,
      moveY: -py / maxR,
    });
  };

  const btnStyle: React.CSSProperties = {
    background: 'rgba(11, 17, 26, 0.80)',
    touchAction: 'none',
  };

  const wheelPx = Math.round(118 * settings.wheelSize);
  const btnScale = settings.buttonSize;
  const opacity = customizeMode ? Math.max(0.85, settings.opacity) : settings.opacity;

  const steerOff = settings.offsets[isWalking ? 'walkPad' : 'steer'];
  const pedalOff = settings.offsets.pedals;
  const actionOff = settings.offsets.actions;

  const clusterRing = customizeMode
    ? 'ring-2 ring-dashed ring-amber-400 bg-amber-500/10 rounded-2xl p-1.5 cursor-grab active:cursor-grabbing'
    : '';

  return (
    <>
      {customizeMode && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-400/70 shadow-2xl"
          style={{ background: 'rgba(10, 16, 24, 0.94)' }}
        >
          <Move className="w-4 h-4 text-amber-300" />
          <span className="text-xs font-semibold text-white">Drag controls to reposition</span>
          <button
            onClick={() => {
              const def = createDefaultControlSettings();
              onUpdateSettings({ offsets: def.offsets });
            }}
            className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-semibold flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            onClick={onExitCustomize}
            className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" />
            Done
          </button>
        </div>
      )}

      <div
        className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-3 pb-14 sm:pb-5 sm:px-5"
        style={{ opacity }}
      >
        {/* LEFT SIDE: Quick Utility Strip + (Steering Wheel / Arrow Buttons / Gyro / Virtual Walk Joystick) */}
        <div className="flex flex-col items-start gap-2 pointer-events-auto">
          <div
            {...clusterDragProps('actions')}
            style={{ transform: `translate(${actionOff.x}px, ${actionOff.y}px)` }}
            className={`flex items-center gap-1.5 ${clusterRing}`}
          >
            <button
              onClick={customizeMode ? undefined : onEnterExit}
              style={btnStyle}
              className="h-11 px-3 rounded-xl border border-white/20 text-white text-[11px] font-semibold flex items-center gap-1.5 active:bg-sky-500/70"
              aria-label={isWalking ? 'Enter car' : 'Exit car'}
            >
              <DoorOpen className="w-4 h-4 text-sky-300" />
              <span>{isWalking ? 'Enter' : 'Exit'}</span>
            </button>
            <button
              onClick={customizeMode ? undefined : onCycleCamera}
              style={btnStyle}
              className="w-11 h-11 rounded-xl border border-white/20 text-slate-200 flex items-center justify-center active:bg-white/20"
              aria-label="Switch camera"
            >
              <Camera className="w-4 h-4" />
            </button>
            {!isWalking && (
              <button
                {...holdProps({ horn: true }, { horn: false })}
                style={btnStyle}
                className="w-11 h-11 rounded-xl border border-white/20 text-amber-300 flex items-center justify-center active:bg-amber-400/50"
                aria-label="Horn"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            {...clusterDragProps(isWalking ? 'walkPad' : 'steer')}
            style={{ transform: `translate(${steerOff.x}px, ${steerOff.y}px)` }}
            className={clusterRing}
          >
            {isWalking ? (
              /* ON-FOOT VIRTUAL ANALOG JOYSTICK */
              <div
                ref={joyElRef}
                onPointerDown={(e) => {
                  if (customizeMode) return;
                  e.preventDefault();
                  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                  joyActiveRef.current = true;
                  updateJoystick(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!joyActiveRef.current || customizeMode) return;
                  updateJoystick(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  joyActiveRef.current = false;
                  setJoyPos({ x: 0, y: 0 });
                  onInput({ moveX: 0, moveY: 0 });
                }}
                onPointerCancel={() => {
                  joyActiveRef.current = false;
                  setJoyPos({ x: 0, y: 0 });
                  onInput({ moveX: 0, moveY: 0 });
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="relative rounded-full border-2 border-white/25 flex items-center justify-center select-none shadow-xl"
                style={{
                  width: wheelPx,
                  height: wheelPx,
                  background: 'rgba(10, 16, 24, 0.56)',
                  touchAction: 'none',
                }}
                aria-label="Walking joystick"
              >
                <div className="w-10 h-10 rounded-full border border-white/15" />
                <div
                  className="absolute rounded-full bg-sky-400/90 border-2 border-white shadow-lg"
                  style={{
                    width: Math.round(wheelPx * 0.36),
                    height: Math.round(wheelPx * 0.36),
                    transform: `translate(${joyPos.x}px, ${joyPos.y}px)`,
                    transition: joyActiveRef.current ? 'none' : 'transform 120ms ease-out',
                  }}
                />
              </div>
            ) : settings.scheme === 'wheel' ? (
              /* ON-SCREEN STEERING WHEEL */
              <div
                ref={wheelElRef}
                onPointerDown={handleWheelDown}
                onPointerMove={handleWheelMove}
                onPointerUp={handleWheelUp}
                onPointerCancel={handleWheelUp}
                onContextMenu={(e) => e.preventDefault()}
                className="relative rounded-full flex items-center justify-center select-none"
                style={{ width: wheelPx, height: wheelPx, touchAction: 'none' }}
                aria-label="Touch steering wheel"
              >
                <svg
                  viewBox="0 0 120 120"
                  className="w-full h-full drop-shadow-xl"
                  style={{
                    transform: `rotate(${wheelAngleDeg}deg)`,
                    transition: draggingWheelRef.current ? 'none' : 'transform 140ms ease-out',
                  }}
                >
                  <circle cx="60" cy="60" r="52" fill="rgba(10,16,24,0.68)" stroke="#334155" strokeWidth="12" />
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="6 6" />
                  <rect x="14" y="54" width="92" height="12" rx="6" fill="#1e293b" />
                  <rect x="54" y="60" width="12" height="44" rx="6" fill="#1e293b" />
                  <circle cx="60" cy="60" r="18" fill="#0f172a" stroke="#475569" strokeWidth="2.5" />
                  <rect x="56" y="4" width="8" height="12" rx="2" fill="#f59e0b" />
                </svg>
              </div>
            ) : settings.scheme === 'gyro' ? (
              /* GYROSCOPE STEERING INDICATOR + SAFE FALLBACK BUTTONS */
              <div className="flex flex-col items-start gap-1.5">
                {gyroStatus === 'needs_permission' ? (
                  <button
                    onClick={requestGyroPermission}
                    className="h-10 px-3 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs shadow-lg"
                  >
                    Enable Tilt Sensor
                  </button>
                ) : (
                  <div
                    className="px-3 py-1.5 rounded-xl border border-sky-400/40 flex flex-col gap-1 min-w-[144px]"
                    style={{ background: 'rgba(10, 16, 24, 0.78)' }}
                  >
                    <div className="text-[10px] font-semibold text-sky-300 text-center">
                      {gyroStatus === 'unavailable' ? 'Gyro unavailable · Use arrows' : 'Tilt Phone to Steer'}
                    </div>
                    <div className="relative h-2 w-full rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 w-3 rounded-full bg-amber-400"
                        style={{
                          left: `calc(50% + ${gyroTilt * 44}% - 6px)`,
                        }}
                      />
                    </div>
                  </div>
                )}
                {/* Always provide quick fallback left/right touch pads when gyro unavailable */}
                {gyroStatus !== 'active' && (
                  <div className="flex items-center gap-2">
                    <button
                      {...holdProps({ steerLeft: 1 }, { steerLeft: 0 })}
                      style={{ ...btnStyle, width: Math.round(58 * btnScale), height: Math.round(54 * btnScale) }}
                      className="rounded-xl border border-white/25 text-white flex items-center justify-center active:bg-sky-500/70"
                      aria-label="Steer Left"
                    >
                      <ArrowLeft className="w-7 h-7" />
                    </button>
                    <button
                      {...holdProps({ steerRight: 1 }, { steerRight: 0 })}
                      style={{ ...btnStyle, width: Math.round(58 * btnScale), height: Math.round(54 * btnScale) }}
                      className="rounded-xl border border-white/25 text-white flex items-center justify-center active:bg-sky-500/70"
                      aria-label="Steer Right"
                    >
                      <ArrowRight className="w-7 h-7" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* LEFT / RIGHT STEERING BUTTONS */
              <div className="flex items-center gap-2.5">
                <button
                  {...holdProps({ steerLeft: 1 }, { steerLeft: 0 })}
                  style={{ ...btnStyle, width: Math.round(64 * btnScale), height: Math.round(64 * btnScale) }}
                  className="rounded-xl border border-white/25 text-white flex items-center justify-center active:bg-sky-500/70"
                  aria-label="Steer Left"
                >
                  <ArrowLeft className="w-8 h-8" />
                </button>
                <button
                  {...holdProps({ steerRight: 1 }, { steerRight: 0 })}
                  style={{ ...btnStyle, width: Math.round(64 * btnScale), height: Math.round(64 * btnScale) }}
                  className="rounded-xl border border-white/25 text-white flex items-center justify-center active:bg-sky-500/70"
                  aria-label="Steer Right"
                >
                  <ArrowRight className="w-8 h-8" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDE: Phone + Interact + (On-Foot Action Cluster OR Driving Pedals Cluster) */}
        <div
          {...clusterDragProps('pedals')}
          style={{ transform: `translate(${pedalOff.x}px, ${pedalOff.y}px)` }}
          className={`flex flex-col items-end gap-2 pointer-events-auto ${clusterRing}`}
        >
          <div className="flex items-center gap-1.5">
            {hasInteract && (
              <button
                onClick={customizeMode ? undefined : onInteract}
                className="h-11 px-4 rounded-xl bg-amber-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 shadow-lg active:scale-95"
              >
                <Hand className="w-4 h-4" />
                ACT
              </button>
            )}
            <button
              onClick={customizeMode ? undefined : onOpenPhone}
              className="relative h-11 px-3.5 rounded-xl border border-sky-400/50 bg-sky-600/85 text-white font-semibold text-xs flex items-center gap-1.5 shadow-lg active:scale-95"
              aria-label="Open smartphone"
            >
              <Smartphone className="w-4 h-4" />
              <span>Phone</span>
              {phoneBadge > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {phoneBadge}
                </span>
              )}
            </button>
          </div>

          {isWalking ? (
            /* DEDICATED ON-FOOT CONTROLS: Jump, Sprint, Crouch */
            <div className="flex items-end gap-2">
              <button
                {...holdProps({ crouch: true }, { crouch: false })}
                style={{
                  background: isCrouching ? 'rgba(245, 158, 11, 0.85)' : 'rgba(11, 17, 26, 0.8)',
                  width: Math.round(58 * btnScale),
                  height: Math.round(58 * btnScale),
                  touchAction: 'none',
                }}
                className={`rounded-xl border font-display font-bold text-[10px] flex flex-col items-center justify-center gap-0.5 ${
                  isCrouching ? 'border-amber-300 text-slate-950' : 'border-white/25 text-slate-100'
                }`}
                aria-label="Crouch"
              >
                <ArrowDownToLine className="w-5 h-5" />
                <span>CROUCH</span>
              </button>
              <button
                {...holdProps({ sprint: true }, { sprint: false })}
                style={{
                  background: isSprinting ? 'rgba(14, 165, 233, 0.85)' : 'rgba(11, 17, 26, 0.8)',
                  width: Math.round(58 * btnScale),
                  height: Math.round(64 * btnScale),
                  touchAction: 'none',
                }}
                className={`rounded-xl border font-display font-bold text-[10px] flex flex-col items-center justify-center gap-0.5 ${
                  isSprinting ? 'border-sky-300 text-slate-950' : 'border-sky-400/40 text-sky-200'
                }`}
                aria-label="Sprint"
              >
                <Footprints className="w-5 h-5" />
                <span>RUN</span>
              </button>
              <button
                {...holdProps({ jump: true }, { jump: false })}
                style={{
                  background: 'rgba(20, 83, 45, 0.85)',
                  width: Math.round(64 * btnScale),
                  height: Math.round(74 * btnScale),
                  touchAction: 'none',
                }}
                className="rounded-xl border border-emerald-400/60 text-emerald-100 font-display font-bold text-[11px] flex flex-col items-center justify-center gap-0.5 active:bg-emerald-500/90"
                aria-label="Jump"
              >
                <ArrowUp className="w-6 h-6" />
                <span>JUMP</span>
              </button>
            </div>
          ) : (
            /* DRIVING PEDALS & GEAR SHIFTER */
            <div className="flex items-end gap-2">
              {transmission === 'manual' && (
                <div className="flex flex-col gap-1.5">
                  <button
                    onPointerDown={() => !customizeMode && onShift(1)}
                    style={btnStyle}
                    className="w-11 h-11 rounded-xl border border-amber-400/40 text-amber-300 font-bold text-lg"
                  >
                    +
                  </button>
                  <button
                    onPointerDown={() => !customizeMode && onShift(-1)}
                    style={btnStyle}
                    className="w-11 h-11 rounded-xl border border-amber-400/40 text-amber-300 font-bold text-lg"
                  >
                    −
                  </button>
                </div>
              )}

              <button
                {...holdProps({ reverse: true }, { reverse: false })}
                style={{
                  ...btnStyle,
                  width: Math.round(48 * btnScale),
                  height: Math.round(64 * btnScale),
                }}
                className="rounded-xl border border-amber-400/45 text-amber-200 font-display font-bold text-xs flex items-center justify-center active:bg-amber-500/70"
              >
                REV
              </button>

              <button
                {...holdProps({ handbrake: true }, { handbrake: false })}
                style={{
                  ...btnStyle,
                  width: Math.round(44 * btnScale),
                  height: Math.round(64 * btnScale),
                }}
                className="rounded-xl border border-red-400/45 text-red-300 font-display font-bold text-xs flex items-center justify-center active:bg-red-500/60"
              >
                P
              </button>

              <button
                {...holdProps({ brake: 1 }, { brake: 0 })}
                style={{
                  background: 'rgba(127, 29, 29, 0.8)',
                  width: Math.round(58 * btnScale),
                  height: Math.round(78 * btnScale),
                  touchAction: 'none',
                }}
                className="rounded-xl border border-red-400/50 text-red-100 font-display font-bold text-xs flex items-center justify-center active:bg-red-500/90"
              >
                BRAKE
              </button>

              <button
                {...holdProps({ throttle: 1 }, { throttle: 0 })}
                style={{
                  background: 'rgba(20, 83, 45, 0.86)',
                  width: Math.round(58 * btnScale),
                  height: Math.round(94 * btnScale),
                  touchAction: 'none',
                }}
                className="rounded-xl border border-emerald-400/60 text-emerald-100 font-display font-bold text-xs flex items-center justify-center active:bg-emerald-500/90"
              >
                GAS
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
