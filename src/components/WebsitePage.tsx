import { FormEvent, useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, CheckCircle2, MapPin, Menu, Play, X } from 'lucide-react';
import heroUzTaxiImg from '../assets/images/hero_uzbekistan_taxi_1797917004467.jpg';
import garageShowroomImg from '../assets/images/car_garage_showroom_1797917003975.jpg';
import norinVillageImg from '../assets/images/norin_village_road_1797917005350.jpg';
import samarkandNightImg from '../assets/images/samarkand_night_drive_1797917005825.jpg';
import { CARS_LIST } from '../game/carsData';
import { BodyStyle, CarId } from '../game/types';
import {
  EXTRA_VILLAGES,
  formatUzs,
  NORIN_SPAWN,
  PARKING_LOTS,
  UZ_ROAD_SEGMENTS,
  UZBEKISTAN_REGIONS,
} from '../game/uzbekistanMap';

interface WebsitePageProps {
  onStartGame: () => void;
  onOpenGarageCar: (carId?: CarId) => void;
  onStartAtLocation: (x: number, z: number, label: string) => void;
}

type CarFilter = 'all' | 'sedan' | 'hatch' | 'suv' | 'van';

const FILTER_LABELS: Array<{ id: CarFilter; label: string }> = [
  { id: 'all', label: `Hammasi (${CARS_LIST.length})` },
  { id: 'sedan', label: 'Sedan' },
  { id: 'hatch', label: 'Hatchback' },
  { id: 'suv', label: 'SUV' },
  { id: 'van', label: 'Furgon' },
];

const BODY_LABELS: Record<BodyStyle, string> = {
  sedan: 'Sedan',
  hatch: 'Hatchback',
  suv: 'SUV',
  van: 'Furgon',
  kei: 'Kompakt',
};

const FEEDBACK_KEY = 'uz_taxi_website_feedback_v1';

export function WebsitePage({
  onStartGame,
  onOpenGarageCar,
  onStartAtLocation,
}: WebsitePageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [carFilter, setCarFilter] = useState<CarFilter>('all');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('norin');

  // Feedback form state
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSubmitted, setFormSubmitted] = useState(false);

  const filteredCars = useMemo(() => {
    if (carFilter === 'all') return CARS_LIST;
    if (carFilter === 'hatch') return CARS_LIST.filter((c) => c.bodyStyle === 'hatch' || c.bodyStyle === 'kei');
    return CARS_LIST.filter((c) => c.bodyStyle === carFilter);
  }, [carFilter]);

  const selectedRegion = useMemo(
    () => UZBEKISTAN_REGIONS.find((r) => r.id === selectedRegionId) ?? UZBEKISTAN_REGIONS[11],
    [selectedRegionId]
  );

  const mapX = (wx: number) => ((wx + 1200) / 2400) * 600;
  const mapY = (wz: number) => ((wz + 790) / 1580) * 390;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanContact = contact.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2) {
      setFormError('Iltimos, ismingizni kamida 2 ta harf bilan kiriting.');
      return;
    }
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanContact);
    const phoneOk = /^[+@]?[\d\s\-()a-zA-Z_]{5,}$/.test(cleanContact);
    if (!emailOk && !phoneOk) {
      setFormError('Email, telefon raqam yoki Telegram manzilini to‘g‘ri kiriting.');
      return;
    }
    if (cleanMessage.length < 8) {
      setFormError('Taklif yoki xabaringizni kamida 8 ta belgi bilan yozing.');
      return;
    }

    setFormError(null);
    try {
      const existingRaw = localStorage.getItem(FEEDBACK_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as unknown[]) : [];
      existing.unshift({
        name: cleanName,
        contact: cleanContact,
        message: cleanMessage,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(FEEDBACK_KEY, JSON.stringify(existing.slice(0, 20)));
    } catch {
      // ignore storage limits
    }
    setFormSubmitted(true);
    setName('');
    setContact('');
    setMessage('');
  };

  const navLinks = [
    { href: '#imkoniyatlar', label: 'Imkoniyatlar' },
    { href: '#xarita', label: 'Xarita' },
    { href: '#avtomobillar', label: 'Avtomobillar' },
    { href: '#boglanish', label: "Bog'lanish" },
  ];

  return (
    <div className="website-scroll fixed inset-0 z-50 overflow-y-auto overflow-x-hidden bg-[#0a0f17] text-slate-100 select-text scroll-smooth">
      {/* Top Bar — Strict 3-zone contract */}
      <header className="sticky top-0 z-40 h-16 border-b border-white/10 bg-[#0a0f17]/95">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-8 px-5 sm:px-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
          >
            O&apos;zbekiston Taxi
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:text-white underline-offset-8 hover:underline decoration-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onStartGame}
              className="hidden sm:inline-flex h-10 px-5 items-center justify-center rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-display font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              O&apos;yinni boshlash
            </button>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden w-10 h-10 rounded-lg border border-white/15 flex items-center justify-center text-white"
              aria-label="Menyuni ochish"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-b border-white/10 bg-[#0d1420] px-5 py-4 space-y-3">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 text-sm font-medium text-slate-200 hover:text-amber-300"
              >
                {item.label}
              </a>
            ))}
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onStartGame();
              }}
              className="w-full h-11 rounded-lg bg-amber-400 text-slate-950 font-display font-bold text-sm"
            >
              O&apos;yinni boshlash
            </button>
          </div>
        )}
      </header>

      <main id="top">
        {/* HERO SECTION */}
        <section className="relative overflow-hidden border-b border-white/10">
          <div className="relative min-h-[540px] lg:min-h-[640px] w-full flex items-end">
            <img
              src={heroUzTaxiImg}
              alt="O'zbekiston shahar ko'chasida quyosh botish paytida ketayotgan oq taksi"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center"
              style={{ background: 'linear-gradient(135deg, #0e1a28, #1c2c3f)' }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(10,15,23,0.42) 0%, rgba(10,15,23,0.34) 38%, rgba(10,15,23,0.88) 82%, #0a0f17 100%)',
              }}
            />

            <div className="relative z-10 mx-auto w-full max-w-[1200px] px-5 sm:px-8 pt-28 pb-12 sm:pb-16">
              <p className="text-xs sm:text-sm font-medium text-amber-300 tracking-wide mb-3">
                3D haydash simulyatori · Norin tumani va barcha 13 viloyat
              </p>
              <h1
                className="font-display font-bold text-white tracking-tight leading-[1.08] max-w-3xl"
                style={{
                  fontSize: 'clamp(2.2rem, 4.6vw, 3.85rem)',
                  textWrap: 'balance',
                }}
              >
                O&apos;zbekiston yo&apos;llarida haqiqiy taksi va yetkazib berish
              </h1>
              <p className="mt-4 max-w-2xl text-[15px] sm:text-base leading-relaxed text-slate-200">
                Damas, Cobalt, Gentra, Nexia, Malibu va boshqa 13 ta mashinani boshqaring.
                Yo&apos;lovchilarni oling, yuklarni yetkazing, avtomobilingizni ta&apos;mirlang va
                do&apos;stlaringiz bilan onlayn xonada birga haydang.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <button
                  onClick={onStartGame}
                  className="h-12 px-7 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-bold text-sm tracking-wide inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  O&apos;yinni boshlash
                </button>
                <button
                  onClick={() => onOpenGarageCar()}
                  className="h-12 px-5 text-sm font-semibold text-white hover:text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  Garajni ko&apos;rish
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Full-width quiet facts bar below hero */}
          <div className="border-t border-white/10 bg-[#0d1420]">
            <div className="mx-auto max-w-[1200px] grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 divide-white/10">
              {[
                { value: String(CARS_LIST.length), label: "O'zbek avtomobillari" },
                { value: '13 + Norin', label: 'Viloyat va tumanlar' },
                { value: '2 300 × 1 520 m', label: 'Kengaytirilgan xarita' },
                { value: String(PARKING_LOTS.length), label: 'Xavfsiz avtoturargoh' },
              ].map((stat) => (
                <div key={stat.label} className="px-5 py-5 sm:px-6">
                  <div className="font-mono-hud text-xl sm:text-2xl font-bold text-white tabular-nums">
                    {stat.value}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ASYMMETRIC CAPABILITIES BENTO GRID */}
        <section id="imkoniyatlar" className="mx-auto max-w-[1200px] px-5 sm:px-8 py-16 sm:py-24">
          <div className="max-w-2xl mb-10 sm:mb-12">
            <h2
              className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              O&apos;yin ichidagi asosiy imkoniyatlar
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
              Brauzerda va Android telefonlarda to&apos;g&apos;ridan-to&apos;g&apos;ri ishlaydi —
              hech qanday alohida dastur o&apos;rnatish shart emas.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* 01 - Wide */}
            <article className="lg:col-span-2 group rounded-xl border border-white/10 bg-[#111824] overflow-hidden flex flex-col">
              <div className="relative h-64 sm:h-72 overflow-hidden bg-slate-900">
                <img
                  src={samarkandNightImg}
                  alt="Tungi Samarqand maydoni yonida chiroqlari yoqilgan sedan"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111824] via-transparent to-transparent" />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    01. Taksi buyurtmalari va yuk yetkazib berish
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300 max-w-2xl">
                    O&apos;yin ichidagi smartfon orqali yo&apos;lovchi so&apos;rovlari va do&apos;kon
                    yuklarini qabul qiling. GPS marshruti bo&apos;ylab yetib boring, reyting
                    to&apos;plang, tez yetkazish bonusi oling va yangi mashinalar sotib oling.
                  </p>
                </div>
                <div className="mt-4 text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Smartfon ilovalari</span>
                  <span aria-hidden="true">·</span>
                  <span>Bank va uylar</span>
                  <span aria-hidden="true">·</span>
                  <span>Kun-tun va ob-havo</span>
                </div>
              </div>
            </article>

            {/* 02 - Side */}
            <article className="group rounded-xl border border-white/10 bg-[#111824] overflow-hidden flex flex-col">
              <div className="relative h-56 lg:h-60 overflow-hidden bg-slate-900">
                <img
                  src={norinVillageImg}
                  alt="Norin tumani qishloq yo'li, paxta dalalari va mahalla uylari"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111824] via-transparent to-transparent" />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    02. Norin tumani va 9 ta qo&apos;shimcha shahar
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Maktab, bozor, mahalla uylari, paxta va g&apos;alla dalalari, bekatlar,
                    AYOQSH, avtomoyka va Chust, Qo&apos;qon, Marg&apos;ilon, G&apos;ijduvon kabi
                    yangi shaharchalar.
                  </p>
                </div>
                <div className="mt-4 text-xs text-slate-400">
                  Xavfsiz yo&apos;l va parking spawn tizimi
                </div>
              </div>
            </article>

            {/* 03 - Typographic Damage Card */}
            <article className="rounded-xl border border-white/10 bg-[#111824] p-6 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  03. Haqiqiy shikastlanish va ta&apos;mirlash
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  To&apos;qnashuv tezligi va yo&apos;nalishiga qarab avtomobilning aynan urilgan
                  qismi shikastlanadi:
                </p>
                <dl className="mt-5 divide-y divide-white/10 text-xs">
                  {[
                    ['Kuzov', 'Old/orqa bamper, kapot, bagaj va eshiklar'],
                    ['Yoritish', 'Har bir fara va orqa chiroq alohida sinadi'],
                    ['Oyna va dvigatel', 'Yorilgan old oyna va quyuq tutun'],
                    ['Ta‘mirlash', 'Avto Servis yoki Garajda pulga tiklash'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-start justify-between gap-4 py-2.5">
                      <dt className="font-semibold text-amber-300 whitespace-nowrap">{k}</dt>
                      <dd className="text-right text-slate-300">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </article>

            {/* 04 - Wide Showroom & Multiplayer */}
            <article className="lg:col-span-2 group rounded-xl border border-white/10 bg-[#111824] overflow-hidden flex flex-col sm:flex-row">
              <div className="relative sm:w-1/2 h-56 sm:h-auto overflow-hidden bg-slate-900">
                <img
                  src={garageShowroomImg}
                  alt="Zamonaviy yopiq avtosalon va garaj"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </div>
              <div className="p-6 sm:w-1/2 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    04. Onlayn multiplayer va shaxsiy garaj
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Xona kodi orqali do&apos;stlaringizni taklif qiling, jonli chatda yozishing va
                    birgalikda O&apos;zbekiston bo&apos;ylab sayohat qiling. Garajda rang, raqam
                    (01–95), uzatmalar qutisi va dvigatel kuchaytirgichlarini sozlang.
                  </p>
                </div>
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <button
                    onClick={() => onOpenGarageCar()}
                    className="h-10 px-4 rounded-lg border border-white/20 hover:border-amber-400 text-xs font-semibold text-white hover:text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    Garajni ochish
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* INTERACTIVE UZBEKISTAN MAP */}
        <section id="xarita" className="border-y border-white/10 bg-[#0d1420] py-16 sm:py-24">
          <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0a0f17] p-3 sm:p-4 overflow-hidden">
                <svg viewBox="0 0 600 390" className="w-full h-auto block" role="img" aria-label="O'zbekiston xaritasi">
                  {UZ_ROAD_SEGMENTS.map((seg, i) => (
                    <line
                      key={i}
                      x1={mapX(seg.x1)}
                      y1={mapY(seg.z1)}
                      x2={mapX(seg.x2)}
                      y2={mapY(seg.z2)}
                      stroke={seg.kind === 'village' ? '#334155' : '#475569'}
                      strokeWidth={seg.kind === 'village' ? 1.5 : 2.6}
                      strokeLinecap="round"
                    />
                  ))}
                  {EXTRA_VILLAGES.map((v) => (
                    <circle
                      key={v.id}
                      cx={mapX(v.x)}
                      cy={mapY(v.z)}
                      r={3.2}
                      fill="#64748b"
                    />
                  ))}
                  {UZBEKISTAN_REGIONS.map((r) => {
                    const active = r.id === selectedRegion.id;
                    return (
                      <g
                        key={r.id}
                        onClick={() => setSelectedRegionId(r.id)}
                        className="cursor-pointer"
                      >
                        {active && (
                          <circle
                            cx={mapX(r.x)}
                            cy={mapY(r.z)}
                            r={13}
                            fill="rgba(251, 191, 36, 0.22)"
                            stroke="#fbbf24"
                            strokeWidth={1.5}
                          />
                        )}
                        <circle
                          cx={mapX(r.x)}
                          cy={mapY(r.z)}
                          r={r.id === 'norin' ? 7 : 5.5}
                          fill={active ? '#fbbf24' : r.color}
                          stroke="#0a0f17"
                          strokeWidth={1.6}
                        />
                        <text
                          x={mapX(r.x)}
                          y={mapY(r.z) - 10}
                          fontSize={r.id === 'norin' || active ? '11' : '9.5'}
                          fontWeight={r.id === 'norin' || active ? '700' : '500'}
                          fill={active ? '#fde68a' : '#e2e8f0'}
                          textAnchor="middle"
                        >
                          {r.id === 'karakalpakstan' ? "Qoraqalp." : r.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs font-medium text-amber-300 tracking-wide">
                    Interaktiv xarita · Hududni tanlang
                  </p>
                  <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    {selectedRegion.name}
                  </h2>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                    Markaz: <strong className="text-white">{selectedRegion.capital}</strong>.
                    Xaritadagi har bir viloyat va tuman magistral yo&apos;llar hamda avtoturargohlar
                    bilan ulangan. Istalgan hududdan to&apos;g&apos;ridan-to&apos;g&apos;ri o&apos;yinni
                    boshlashingiz mumkin.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {['norin', 'tashkent', 'namangan', 'fergana', 'andijan', 'samarkand', 'bukhara', 'khorezm'].map(
                    (id) => {
                      const reg = UZBEKISTAN_REGIONS.find((r) => r.id === id);
                      if (!reg) return null;
                      const active = reg.id === selectedRegion.id;
                      return (
                        <button
                          key={reg.id}
                          onClick={() => setSelectedRegionId(reg.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-amber-400 text-slate-950 font-semibold'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {reg.name}
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => {
                      const tx = selectedRegion.id === 'norin' ? NORIN_SPAWN.x : selectedRegion.x;
                      const tz = selectedRegion.id === 'norin' ? NORIN_SPAWN.z : selectedRegion.z + 22;
                      onStartAtLocation(tx, tz, selectedRegion.name);
                    }}
                    className="h-11 px-6 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <MapPin className="w-4 h-4" />
                    Shu hududda o&apos;ynash
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 13 UZBEK CARS CATALOG */}
        <section id="avtomobillar" className="mx-auto max-w-[1200px] px-5 sm:px-8 py-16 sm:py-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
                Avtomobillar katalogi
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Har bir mashina alohida 3D model, salon, dvigatel ovozi va boshqaruv fizikasiga ega.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/5 overflow-x-auto max-w-full">
              {FILTER_LABELS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setCarFilter(f.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    carFilter === f.id
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCars.map((car) => (
              <div
                key={car.id}
                className="rounded-xl border border-white/10 bg-[#111824] p-5 flex flex-col justify-between hover:border-white/25 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span>{BODY_LABELS[car.bodyStyle]}</span>
                    <span className="font-mono-hud tabular-nums">{car.year}</span>
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold text-white">
                    {car.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {car.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                  <div className="text-xs font-mono-hud tabular-nums text-slate-300">
                    <span className="text-white font-semibold">{car.horsepower} HP</span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span>{car.topSpeedKmh} km/h</span>
                    <div className="mt-0.5 text-[11px] text-emerald-400">
                      {formatUzs(car.priceUzs)}
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenGarageCar(car.id)}
                    className="h-9 px-3.5 rounded-lg bg-white/5 hover:bg-amber-400 text-xs font-semibold text-white hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
                  >
                    Garajda ko&apos;rish
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* CONTROLS + CONTACT / FEEDBACK FORM */}
        <section id="boglanish" className="border-t border-white/10 bg-[#0d1420] py-16 sm:py-24">
          <div className="mx-auto max-w-[1200px] px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Boshqaruv va talablar
              </h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Kompyuter va telefon uchun to&apos;liq moslashtirilgan boshqaruv hamda 4 xil grafika
                sifati (Low, Medium, High, Ultra).
              </p>

              <dl className="mt-6 divide-y divide-white/10 text-sm">
                {[
                  ['Harakat / Rul', 'WASD yoki sensorli rul / Giroskop'],
                  ['Mashinadan chiqish', 'F tugmasi yoki Eshik belgisi'],
                  ['Smartfon & Xarita', 'P tugmasi yoki Phone belgisi'],
                  ['Garaj va ta‘mir', 'G tugmasi yoki Garaj belgisi'],
                  ['Kamera & Chiroqlar', 'V (kamera), L (fara), Z / X (burilish)'],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-start justify-between gap-4 py-3">
                    <dt className="text-slate-400">{label}</dt>
                    <dd className="text-right text-slate-100 font-medium">{val}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-xl border border-white/10 bg-[#111824] p-6 sm:p-8">
                <h3 className="font-display text-xl font-bold text-white">
                  Taklif yoki fikr qoldirish
                </h3>
                <p className="mt-1.5 text-sm text-slate-400">
                  Yangi mashina, shahar yoki xatolik haqida yozib qoldiring.
                </p>

                {formSubmitted ? (
                  <div className="mt-6 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-5 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-emerald-200">
                        Xabaringiz saqlandi. Rahmat!
                      </div>
                      <p className="mt-1 text-xs text-slate-300">
                        Yana taklif yozish uchun quyidagi tugmani bosing.
                      </p>
                      <button
                        onClick={() => setFormSubmitted(false)}
                        className="mt-3 text-xs font-semibold text-amber-300 hover:underline"
                      >
                        Yangi xabar yozish
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="wf-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                          Ismingiz
                        </label>
                        <input
                          id="wf-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Masalan: Jasur"
                          className="w-full h-11 px-3.5 rounded-lg bg-[#0a0f17] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label htmlFor="wf-contact" className="block text-xs font-medium text-slate-300 mb-1.5">
                          Email yoki Telegram
                        </label>
                        <input
                          id="wf-contact"
                          type="text"
                          value={contact}
                          onChange={(e) => setContact(e.target.value)}
                          placeholder="@username yoki email"
                          className="w-full h-11 px-3.5 rounded-lg bg-[#0a0f17] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="wf-msg" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Xabar
                      </label>
                      <textarea
                        id="wf-msg"
                        rows={3}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Qaysi mashina yoki hududni qo‘shishni xohlaysiz?"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#0a0f17] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
                      />
                    </div>

                    {formError && (
                      <p className="text-xs font-medium text-red-400" role="alert">
                        {formError}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="h-11 px-6 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm transition-colors whitespace-nowrap"
                    >
                      Xabar yuborish
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#0a0f17] py-8">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="font-display font-bold text-sm text-white">
            O&apos;zbekiston Taxi Simulator
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6">
            {navLinks.map((item) => (
              <a key={item.href} href={item.href} className="hover:text-white transition-colors">
                {item.label}
              </a>
            ))}
            <button onClick={onStartGame} className="text-amber-300 hover:underline font-medium">
              O&apos;yinni boshlash
            </button>
          </div>
          <div>© {new Date().getFullYear()} O&apos;zbekiston Taxi Simulator</div>
        </div>
      </footer>
    </div>
  );
}
