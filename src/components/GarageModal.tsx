import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Lock, Wrench, X } from 'lucide-react';
import { CarDamageState, CarId, CarUpgrades, PlateConfig, TransmissionMode } from '../game/types';
import { CARS_BY_ID, CARS_LIST, PAINT_OPTIONS, UZ_REGIONS } from '../game/carsData';
import { formatUzs } from '../game/uzbekistanMap';

interface GarageModalProps {
  selectedCarId: CarId;
  selectedPaintId: string;
  plate: PlateConfig;
  transmission: TransmissionMode;
  moneyUzs: number;
  ownedCars: CarId[];
  upgrades: CarUpgrades;
  health: number;
  damage: CarDamageState;
  onRepairCar: (costUzs: number) => void;
  onSelectCar: (id: CarId) => void;
  onBuyCar: (id: CarId) => void;
  onUpgrade: (part: keyof CarUpgrades, costUzs: number) => void;
  onSelectPaint: (paintId: string) => void;
  onChangePlate: (plate: PlateConfig) => void;
  onChangeTransmission: (mode: TransmissionMode) => void;
  onClose: () => void;
}

type GarageTab = 'cars' | 'paint' | 'upgrades' | 'plate';

const UPGRADE_DEFS: Array<{
  key: keyof CarUpgrades;
  label: string;
  desc: string;
  costs: number[];
}> = [
  { key: 'engine', label: 'Engine', desc: 'More horsepower & top speed', costs: [12_000_000, 24_000_000, 40_000_000] },
  { key: 'turbo', label: 'Turbo', desc: 'Faster acceleration & boost', costs: [18_000_000, 35_000_000] },
  { key: 'brakes', label: 'Brakes', desc: 'Shorter stopping distance', costs: [8_000_000, 16_000_000] },
  { key: 'tires', label: 'Tires', desc: 'Better cornering & rain grip', costs: [7_000_000, 14_000_000] },
];

export function GarageModal({
  selectedCarId,
  selectedPaintId,
  plate,
  transmission,
  moneyUzs,
  ownedCars,
  upgrades,
  health,
  damage,
  onRepairCar,
  onSelectCar,
  onBuyCar,
  onUpgrade,
  onSelectPaint,
  onChangePlate,
  onChangeTransmission,
  onClose,
}: GarageModalProps) {
  const [tab, setTab] = useState<GarageTab>('cars');
  const spec = CARS_BY_ID[selectedCarId];
  const carIndex = CARS_LIST.findIndex((c) => c.id === selectedCarId);
  const isOwned = ownedCars.includes(selectedCarId);
  const canAffordCar = moneyUzs >= spec.priceUzs;
  const roundedHp = Math.max(0, Math.min(100, Math.round(health)));
  const missingHp = Math.max(0, 100 - health);
  const hasVisibleDamage =
    missingHp >= 1 ||
    damage.front > 0.08 ||
    damage.rear > 0.08 ||
    damage.left > 0.08 ||
    damage.right > 0.08 ||
    damage.windshield > 0.08 ||
    damage.engine > 0.08 ||
    damage.headlightLeftBroken ||
    damage.headlightRightBroken ||
    damage.taillightLeftBroken ||
    damage.taillightRightBroken;
  const repairCost = !hasVisibleDamage
    ? 0
    : Math.max(50_000, Math.round((Math.max(12, missingHp) * 3500) / 5000) * 5000);
  const canAffordRepair = moneyUzs >= repairCost;

  const cycleCar = (dir: -1 | 1) => {
    const nextIdx = (carIndex + dir + CARS_LIST.length) % CARS_LIST.length;
    onSelectCar(CARS_LIST[nextIdx].id);
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Showroom Header — leaves center 3D car open & draggable */}
      <div className="flex items-start justify-between gap-3 pointer-events-auto">
        <div
          className="px-4 py-2.5 rounded-lg border border-white/12 text-white shadow-xl max-w-[66vw]"
          style={{ background: 'rgba(11, 17, 26, 0.88)' }}
        >
          <div className="flex items-center gap-2 text-[11px] font-medium text-sky-300 tracking-wide">
            <span>{carIndex + 1} / {CARS_LIST.length}</span>
            <span aria-hidden="true">·</span>
            <span>{spec.year}</span>
            <span aria-hidden="true">·</span>
            <span>{spec.engineLabel}</span>
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <button
              onClick={() => cycleCar(-1)}
              className="w-7 h-7 flex items-center justify-center rounded bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label="Previous car"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="font-display text-lg sm:text-2xl font-bold tracking-tight whitespace-nowrap truncate">
              {spec.name}
            </h2>
            <button
              onClick={() => cycleCar(1)}
              className="w-7 h-7 flex items-center justify-center rounded bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label="Next car"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
            <span className="font-mono-hud font-bold text-emerald-400">{formatUzs(moneyUzs)}</span>
            {isOwned && (
              <span
                className={`font-mono-hud font-semibold ${
                  roundedHp < 45 ? 'text-red-400' : roundedHp < 78 ? 'text-amber-300' : 'text-sky-300'
                }`}
              >
                HP {roundedHp}%
              </span>
            )}
            {!isOwned && (
              <span className="text-amber-300 font-mono-hud font-semibold">
                Price: {formatUzs(spec.priceUzs)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOwned && repairCost > 0 && (
            <button
              onClick={() => onRepairCar(repairCost)}
              disabled={!canAffordRepair}
              className="h-11 px-3 sm:px-4 rounded-lg font-display font-bold text-xs sm:text-sm tracking-wide bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap"
              title="Repair body, lights, glass, and engine"
            >
              <Wrench className="w-4 h-4" />
              <span>Repair · {Math.round(repairCost / 1000)}k</span>
            </button>
          )}
          {isOwned ? (
            <button
              onClick={onClose}
              className="h-11 px-5 rounded-lg font-display font-bold text-sm tracking-wide bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-2 shadow-lg transition-colors whitespace-nowrap"
            >
              Drive
            </button>
          ) : (
            <button
              onClick={() => onBuyCar(selectedCarId)}
              disabled={!canAffordCar}
              className="h-11 px-4 rounded-lg font-display font-bold text-xs sm:text-sm tracking-wide bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 flex items-center gap-1.5 shadow-lg transition-colors whitespace-nowrap"
            >
              Buy · {Math.round(spec.priceUzs / 1_000_000)}M
            </button>
          )}
          <button
            onClick={onClose}
            className="w-11 h-11 rounded-lg border border-white/15 flex items-center justify-center text-white hover:bg-white/15 transition-colors"
            style={{ background: 'rgba(11, 17, 26, 0.88)' }}
            aria-label="Close garage"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom Consolidated Garage Dock */}
      <div
        className="pointer-events-auto w-full max-w-[980px] mx-auto rounded-xl border border-white/15 shadow-2xl overflow-hidden"
        style={{ background: 'rgba(10, 16, 24, 0.92)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/10">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/5 overflow-x-auto">
            {([
              ['cars', `Cars (${CARS_LIST.length})`],
              ['paint', 'Paint'],
              ['upgrades', 'Upgrades'],
              ['plate', 'Plate & Gearbox'],
            ] as Array<[GarageTab, string]>).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === id
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono-hud text-slate-300">
            <span><strong className="text-white">{spec.horsepower + upgrades.engine * 14 + upgrades.turbo * 18}</strong> HP</span>
            <span><strong className="text-white">{spec.topSpeedKmh + upgrades.engine * 10 + upgrades.turbo * 8}</strong> km/h</span>
            <span className="hidden sm:inline"><strong className="text-white">{spec.cargoCapacity}</strong>x Cargo</span>
          </div>
        </div>

        <div className="p-3">
          {tab === 'cars' && (
            <div className="flex gap-2 overflow-x-auto pb-1 garage-scroll">
              {CARS_LIST.map((car) => {
                const active = car.id === selectedCarId;
                const owned = ownedCars.includes(car.id);
                return (
                  <button
                    key={car.id}
                    onClick={() => onSelectCar(car.id)}
                    className={`shrink-0 w-[142px] text-left px-2.5 py-2 rounded-lg border transition-colors ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-hud">
                      <span className="opacity-75">{car.horsepower} HP</span>
                      {owned ? (
                        <span className="text-emerald-400 font-semibold">Owned</span>
                      ) : (
                        <span className="text-amber-300 flex items-center gap-0.5">
                          <Lock className="w-2.5 h-2.5" />
                          {Math.round(car.priceUzs / 1_000_000)}M
                        </span>
                      )}
                    </div>
                    <div className="font-display font-semibold text-xs mt-0.5 truncate">
                      {car.name.replace('Chevrolet ', '').replace('Daewoo ', '')}
                    </div>
                    <div className="text-[10px] opacity-70 truncate">
                      {car.topSpeedKmh} km/h · {car.bodyStyle.toUpperCase()}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'paint' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 garage-scroll">
              {PAINT_OPTIONS.map((p) => {
                const active = p.id === selectedPaintId;
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelectPaint(p.id)}
                    className={`shrink-0 flex flex-col items-center gap-1 px-2 py-1.5 rounded-lg border transition-colors min-w-[74px] ${
                      active ? 'border-sky-400 bg-white/12' : 'border-transparent hover:bg-white/8'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-full border border-white/30 flex items-center justify-center shadow-inner"
                      style={{ backgroundColor: p.hex }}
                    >
                      {active && (
                        <Check
                          className="w-4 h-4"
                          style={{
                            color:
                              p.id === 'white' ||
                              p.id === 'pearl' ||
                              p.id === 'silver' ||
                              p.id === 'yellow' ||
                              p.id === 'gold'
                                ? '#0f172a'
                                : '#ffffff',
                          }}
                        />
                      )}
                    </span>
                    <span className="text-[10px] text-slate-200 font-medium whitespace-nowrap">{p.uzName}</span>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'upgrades' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {UPGRADE_DEFS.map((u) => {
                const lvl = upgrades[u.key];
                const maxLvl = u.costs.length;
                const isMax = lvl >= maxLvl;
                const nextCost = isMax ? 0 : u.costs[lvl];
                const affordable = moneyUzs >= nextCost;
                return (
                  <div
                    key={u.key}
                    className="p-2.5 rounded-lg border border-white/10 bg-white/5 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-xs text-white flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-sky-400" />
                          {u.label}
                        </span>
                        <span className="font-mono-hud text-[10px] text-slate-300">
                          Lv {lvl}/{maxLvl}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{u.desc}</div>
                      <div className="flex gap-1 mt-2">
                        {u.costs.map((_, i) => (
                          <div
                            key={i}
                            className={`h-1.5 flex-1 rounded-full ${
                              i < lvl ? 'bg-emerald-400' : 'bg-white/15'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    {isMax ? (
                      <div className="h-8 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold flex items-center justify-center">
                        Max Level
                      </div>
                    ) : (
                      <button
                        onClick={() => onUpgrade(u.key, nextCost)}
                        disabled={!isOwned || !affordable}
                        className="h-8 rounded-md bg-amber-400 hover:bg-amber-300 disabled:bg-white/10 disabled:text-slate-500 text-slate-950 text-[11px] font-bold transition-colors"
                      >
                        {isOwned ? `Upgrade · ${Math.round(nextCost / 1_000_000)}M` : 'Buy Car First'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'plate' && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-stretch h-11 rounded border-2 border-slate-900 bg-slate-100 text-slate-950 font-display font-bold shadow">
                  <select
                    value={plate.region}
                    onChange={(e) => onChangePlate({ ...plate, region: e.target.value })}
                    className="w-14 text-center text-lg bg-transparent border-r-2 border-slate-900 outline-none cursor-pointer"
                    aria-label="Uzbek region code"
                  >
                    {UZ_REGIONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={plate.series}
                    maxLength={8}
                    onChange={(e) =>
                      onChangePlate({
                        ...plate,
                        series: e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, ''),
                      })
                    }
                    className="w-32 px-2 text-lg tracking-wider text-center bg-transparent outline-none uppercase"
                    aria-label="License plate characters"
                  />
                  <div className="w-8 flex flex-col items-center justify-center border-l border-slate-300 text-[9px] leading-none font-bold text-sky-700">
                    <span className="w-5 h-3 mb-0.5 block rounded-[1px] overflow-hidden border border-slate-300">
                      <span className="block h-1 bg-[#0099b5]" />
                      <span className="block h-1 bg-white" />
                      <span className="block h-1 bg-[#1eb53a]" />
                    </span>
                    UZ
                  </div>
                </div>
                <span className="text-xs text-slate-400">
                  {UZ_REGIONS.find((r) => r.code === plate.region)?.name ?? 'Namangan'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-medium">Transmission</span>
                <div className="flex p-0.5 rounded-lg bg-white/8 border border-white/10">
                  <button
                    onClick={() => onChangeTransmission('auto')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      transmission === 'auto'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Automatic
                  </button>
                  <button
                    onClick={() => onChangeTransmission('manual')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      transmission === 'manual'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Manual (Q/E)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
