"use client";

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';
import Link from 'next/link';

interface CircuitInfo {
  slug?: string | null;
  name?: string | null;
  city?: string | null;
  circuit_image_url?: string | null;
}

interface Race {
  id: number;
  round: number;
  year: number;
  race_name: string;
  race_start: string;
  fp1_start: string;
  fp2_start: string;
  fp3_start: string;
  qualifying_start: string;
  sprint_race_start?: string;
  has_sprint: boolean;
  status: string;
  circuits?: CircuitInfo | CircuitInfo[] | null;
}

interface Prediction {
  race_id: number;
  type: 'race' | 'qualy' | 'sprint';
}

function getCircuitData(race: Race): CircuitInfo | null {
  if (!race.circuits) return null;
  return Array.isArray(race.circuits) ? race.circuits[0] ?? null : race.circuits;
}

function getCircuitImageSrc(race: Race, circuit: CircuitInfo | null): string | null {
  if (circuit?.circuit_image_url) return circuit.circuit_image_url;

  const source = `${circuit?.slug ?? ''} ${race.race_name ?? ''} ${circuit?.city ?? ''}`.toLowerCase();
  if (source.includes('bahrain') || source.includes('bahrein') || source.includes('sakhir')) {
    return '/circuits/bahrain.svg';
  }

  return null;
}

function CalendarPageContent() {
  const searchParams = useSearchParams();
  const yearParam = searchParams.get('year');
  const parsedYear = yearParam ? Number(yearParam) : 2027;
  const selectedYear = Number.isNaN(parsedYear) ? 2027 : parsedYear;

  const [races, setRaces] = useState<Race[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    let isCancelled = false;

    async function fetchData() {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();

      // Filter op geselecteerd jaar (standaard 2027) en status 'scheduled', incl. join naar circuits
      const { data: racesData } = await supabase
        .from('races')
        .select(`
          id,
          round,
          year,
          race_name,
          race_start,
          fp1_start,
          fp2_start,
          fp3_start,
          qualifying_start,
          sprint_race_start,
          has_sprint,
          status,
          circuits (
            slug,
            name,
            city,
            circuit_image_url
          )
        `)
        .eq('year', selectedYear)
        .eq('status', 'scheduled')
        .order('round', { ascending: true });

      const seasonRaces = (racesData as Race[] | null) || [];
      if (!isCancelled) {
        setRaces(seasonRaces);
      }

      if (user && seasonRaces.length > 0) {
        const raceIds = seasonRaces.map((r) => r.id);

        const [racePreds, qualiPreds, sprintPreds] = await Promise.all([
          supabase
            .from('predictions_race')
            .select('race_id')
            .eq('user_id', user.id)
            .in('race_id', raceIds),
          supabase
            .from('predictions_qualifying')
            .select('race_id')
            .eq('user_id', user.id)
            .in('race_id', raceIds),
          supabase
            .from('predictions_sprint')
            .select('race_id')
            .eq('user_id', user.id)
            .in('race_id', raceIds),
        ]);

        const all: Prediction[] = [];
        racePreds.data?.forEach((p) => all.push({ race_id: p.race_id, type: 'race' }));
        qualiPreds.data?.forEach((p) => all.push({ race_id: p.race_id, type: 'qualy' }));
        sprintPreds.data?.forEach((p) => all.push({ race_id: p.race_id, type: 'sprint' }));

        if (!isCancelled) {
          setPredictions(all);
        }
      } else if (!isCancelled) {
        setPredictions([]);
      }

      if (!isCancelled) {
        setLoading(false);
      }
    }

    fetchData();
    return () => {
      isCancelled = true;
    };
  }, [selectedYear, supabase]);

  useEffect(() => {
    if (!loading && races.length > 0) {
      const now = new Date();
      const nextRaceIndex = races.findIndex((r) => new Date(r.race_start) > now);

      if (nextRaceIndex !== -1) {
        setTimeout(() => {
          const element = document.getElementById(`race-card-${races[nextRaceIndex].id}`);
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 100);
      }
    }
  }, [loading, races]);

  const formatSessionTime = (dateStr: string | null) => {
    if (!dateStr) return "-";
    const date = new Date(dateStr);

    const day = date.toLocaleDateString('nl-NL', {
      weekday: 'short',
      timeZone: 'Europe/Amsterdam'
    }).replace('.', '');

    const time = date.toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Europe/Amsterdam'
    });

    return `${day.charAt(0).toUpperCase() + day.slice(1)} ${time}`;
  };

  const formatDateRange = (fp1: string, race: string) => {
    if (!fp1 || !race) return "";
    const start = new Date(fp1);
    const end = new Date(race);
    const month = end.toLocaleDateString('nl-NL', { month: 'short' });
    return start.getMonth() === end.getMonth()
      ? `${start.getDate()}-${end.getDate()} ${month}`
      : `${start.getDate()} ${start.toLocaleDateString('nl-NL', { month: 'short' })} - ${end.getDate()} ${month}`;
  };

  if (loading) return (
    <div className="min-h-screen bg-[#0f111a] flex items-center justify-center font-f1 italic text-[#e10600]">
      KALENDER LADEN...
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0f111a] text-white flex flex-col">
      <header className="sticky top-0 z-[60] bg-[#0f111a]/90 backdrop-blur-xl border-b border-white/10 p-6 md:p-10 shadow-2xl">
        <div className="max-w-5xl mx-auto">
          <div className="w-16 md:w-24 h-1 bg-[#e10600] mb-4 shadow-[0_0_15px_rgba(225,6,0,0.5)]"></div>
          <h1 className="font-f1 text-3xl md:text-6xl font-black italic uppercase tracking-tighter">
            F1 Kalender <span className="text-slate-500">{selectedYear}</span>
          </h1>
        </div>
      </header>

      <main className="flex-1 p-6 md:p-12 pb-32">
        <div className="max-w-5xl mx-auto grid gap-6 md:grid-cols-2">
          {races.map((race: Race) => {
            const preds = predictions.filter((p) => p.race_id === race.id);
            const hasQualy = preds.some((p) => p.type === 'qualy');
            const hasRace = preds.some((p) => p.type === 'race');
            const hasSprint = preds.some((p) => p.type === 'sprint');
            const needsSprint = race.has_sprint;
            const isComplete = needsSprint ? (hasQualy && hasRace && hasSprint) : (hasQualy && hasRace);
            const dateRangeLabel = formatDateRange(race.fp1_start, race.race_start);
            const circuit = getCircuitData(race);
            const circuitCity = circuit?.city ?? '';
            const circuitSlug = circuit?.slug ?? '';
            const circuitSrc = getCircuitImageSrc(race, circuit);

            return (
              <Link
                key={race.id}
                id={`race-card-${race.id}`}
                href={`/races/${race.id}`}
                className="group relative p-[1px] rounded-3xl transition-all duration-500 overflow-hidden block hover:shadow-[0_0_20px_rgba(225,6,0,0.15)]"
              >
                <div className={`absolute inset-0 transition-opacity duration-500 ${
                  isComplete
                    ? 'bg-[conic-gradient(from_180deg_at_0%_50%,#22c55e_0deg,#22c55e_40deg,transparent_90deg)] opacity-100'
                    : 'bg-[conic-gradient(from_180deg_at_0%_50%,#e10600_0deg,#e10600_40deg,transparent_90deg)] opacity-40 group-hover:opacity-100'
                }`} />

                <div className="relative bg-[#161a23] rounded-[calc(1.5rem-1px)] p-4 sm:p-5 h-full flex flex-col justify-between transition-colors group-hover:bg-[#1c222d] overflow-hidden">
                  {/* Header met gestapelde Round + Datum links en circuitschema rechts */}
                  <div className="relative z-10 flex justify-between items-start gap-2 mb-1">
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex items-start gap-2">
                        <div className="flex flex-col leading-none">
                          <span className={`font-f1 ${isComplete ? 'text-green-500' : 'text-[#e10600]'} uppercase text-xs md:text-sm tracking-[0.15em] font-black italic`}>
                            ROUND {race.round}
                          </span>
                          {dateRangeLabel && (
                            <span className={`font-f1 ${isComplete ? 'text-green-400/80' : 'text-slate-400'} uppercase text-[11px] tracking-[0.15em] font-black italic mt-0.5`}>
                              {dateRangeLabel}
                            </span>
                          )}
                        </div>

                        {isComplete && (
                          <div className="bg-green-500/20 text-green-500 p-1 rounded-full shrink-0">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          </div>
                        )}
                      </div>

                      <div>
                        <h2 className="font-f1 text-2xl font-black italic uppercase leading-tight tracking-tight mb-0.5 text-white group-hover:text-[#e10600] transition-colors">
                          {race.race_name}
                        </h2>
                        <p className="text-slate-200 font-f1 font-black uppercase text-sm tracking-widest italic">
                          {circuitCity}
                        </p>
                      </div>
                    </div>

                    <div className="w-40 h-24 sm:w-48 sm:h-28 shrink-0 flex items-center justify-end overflow-hidden pointer-events-none">
                      {circuitSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={circuitSrc}
                          alt={`Circuitschema ${race.race_name}`}
                          className="w-full h-full object-contain opacity-80 group-hover:opacity-100 transition-opacity duration-300"
                        />
                      ) : (
                        <span className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-slate-500/60">
                          {circuitSlug || `R${race.round}`}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Sessietijden zonder horizontale scheidingslijn */}
                  <div className="grid grid-cols-5 gap-1 mb-3 pt-2 relative z-10">
                    <div className="flex flex-col items-center text-center">
                      <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">FP1</span>
                      <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp1_start)}</span>
                    </div>

                    {race.has_sprint ? (
                      <>
                        <div className="flex flex-col items-center text-center">
                          <span className="text-[10px] text-orange-500 uppercase font-black tracking-wider">SQ</span>
                          <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp2_start)}</span>
                        </div>
                        <div className="flex flex-col items-center text-center">
                          <span className="text-[10px] text-orange-500 uppercase font-black tracking-wider">Sprint</span>
                          <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.sprint_race_start || null)}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex flex-col items-center text-center">
                          <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">FP2</span>
                          <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp2_start)}</span>
                        </div>
                        <div className="flex flex-col items-center text-center">
                          <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">FP3</span>
                          <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp3_start)}</span>
                        </div>
                      </>
                    )}

                    <div className="flex flex-col items-center text-center">
                      <span className="text-[10px] text-[#e10600] uppercase font-black tracking-wider">Qualy</span>
                      <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.qualifying_start)}</span>
                    </div>
                    <div className="flex flex-col items-center text-center">
                      <span className="text-[10px] text-[#e10600] uppercase font-black tracking-wider">Race</span>
                      <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.race_start)}</span>
                    </div>
                  </div>

                  {/* Compacte voorspellingsbalken onderin */}
                  <div className="flex gap-2.5 mt-auto relative z-10">
                    {needsSprint && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] text-slate-300 uppercase font-black tracking-wider">Sprint</span>
                        <div className={`h-1.5 w-11 rounded-full transition-all duration-500 ${hasSprint ? 'bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.3)]' : 'bg-slate-800'}`} />
                      </div>
                    )}
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-slate-300 uppercase font-black tracking-wider">Qualy</span>
                      <div className={`h-1.5 w-11 rounded-full transition-all duration-500 ${hasQualy ? 'bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.3)]' : 'bg-slate-800'}`} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] text-slate-300 uppercase font-black tracking-wider">Race</span>
                      <div className={`h-1.5 w-11 rounded-full transition-all duration-500 ${hasRace ? 'bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.3)]' : 'bg-slate-800'}`} />
                    </div>
                  </div>

                  <div className={`absolute -right-2 -bottom-7 font-f1 text-[120px] font-black italic transition-colors select-none pointer-events-none opacity-[0.04] uppercase leading-none ${
                    isComplete ? 'text-green-500' : 'text-white'
                  }`}>
                    {race.round}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0f111a] flex items-center justify-center font-f1 italic text-[#e10600]">
          KALENDER LADEN...
        </div>
      }
    >
      <CalendarPageContent />
    </Suspense>
  );
}