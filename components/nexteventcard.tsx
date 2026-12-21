import { createClient } from '@/utils/supabase/server';
import { headers } from 'next/headers';
import Link from 'next/link';

interface Prediction {
  race_id: number;
  type: 'race' | 'qualy' | 'sprint';
}

interface RaceRecord {
  id: number;
  year: number;
  round: number | string;
  slug?: string | null;
  race_name: string;
  city_name: string;
  has_sprint: boolean;
  fp1_start: string | null;
  fp2_start: string | null;
  fp3_start: string | null;
  qualifying_start: string | null;
  sprint_race_start: string | null;
  race_start: string | null;
  circuit_image_url?: string | null;
  track_image_url?: string | null;
  status: string;
}

function getCircuitImageSrc(race: RaceRecord): string | null {
  // 1. Gebruik eerst de expliciete URL/pad uit Supabase (bijv. "/circuits/bahrain.svg")
  const explicit = race.circuit_image_url || race.track_image_url;
  if (explicit) return explicit;

  // 2. Fallback voor testfase: alleen Bahrein/Sakhir koppelen aan /circuits/bahrain.svg
  const source = `${race.slug ?? ''} ${race.race_name ?? ''} ${race.city_name ?? ''}`.toLowerCase();
  if (source.includes('bahrain') || source.includes('bahrein') || source.includes('sakhir')) {
    return '/circuits/bahrain.svg';
  }

  return null;
}

export default async function NextEventCard() {
  await headers();
  const supabase = await createClient();

  const bufferTime = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();

  // Filter op seizoen 2027 en status 'scheduled'
  const { data: race } = await supabase
    .from('races')
    .select('*')
    .eq('year', 2027)
    .gt('race_start', bufferTime)
    .eq('status', 'scheduled')
    .order('race_start', { ascending: true })
    .limit(1)
    .maybeSingle<RaceRecord>();

  if (!race) {
    return (
      <div className="p-8 text-slate-500 font-f1 italic">
        De laatste race van het 2027-seizoen is afgevlagd. Op naar het volgend raceseizoen!..
      </div>
    );
  }

  const { data: { user } } = await supabase.auth.getUser();
  let preds: Prediction[] = [];

  if (user) {
    const [racePreds, qualiPreds, sprintPreds] = await Promise.all([
      supabase.from('predictions_race').select('race_id').eq('user_id', user.id).eq('race_id', race.id),
      supabase.from('predictions_qualifying').select('race_id').eq('user_id', user.id).eq('race_id', race.id),
      supabase.from('predictions_sprint').select('race_id').eq('user_id', user.id).eq('race_id', race.id),
    ]);

    if (racePreds.data?.length) preds.push({ race_id: race.id, type: 'race' });
    if (qualiPreds.data?.length) preds.push({ race_id: race.id, type: 'qualy' });
    if (sprintPreds.data?.length) preds.push({ race_id: race.id, type: 'sprint' });
  }

  const hasQualy = preds.some(p => p.type === 'qualy');
  const hasRace = preds.some(p => p.type === 'race');
  const hasSprint = preds.some(p => p.type === 'sprint');
  const needsSprint = !!race.has_sprint;
  const isComplete = needsSprint ? (hasQualy && hasRace && hasSprint) : (hasQualy && hasRace);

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

  const formatDateRange = (fp1: string | null, raceStart: string | null) => {
    if (!fp1 || !raceStart) return "";
    const start = new Date(fp1);
    const end = new Date(raceStart);
    const month = end.toLocaleDateString('nl-NL', { month: 'short' });
    return `${start.getDate()}-${end.getDate()} ${month}`;
  };

  const eventLabel = race.race_start && new Date(race.race_start) > new Date() ? 'NEXT EVENT' : 'LIVE / RECENT';
  const dateRangeLabel = formatDateRange(race.fp1_start, race.race_start);
  const circuitSrc = getCircuitImageSrc(race);

  return (
    <Link
      href={`/races/${race.id}`}
      className="relative p-6 h-full min-h-[160px] flex flex-col justify-between overflow-hidden group/card border border-white/5 rounded-3xl bg-[#161a23]"
    >
      {/* Header + groter circuitschema naadloos rechtsboven */}
      <div className="relative z-10 flex justify-between items-start gap-4 mb-2">
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-start gap-2">
            <div className="flex flex-col leading-none">
              <span className={`font-f1 ${isComplete ? 'text-green-500' : 'text-[#e10600]'} uppercase text-sm md:text-base tracking-[0.15em] font-black italic`}>
                {eventLabel}
              </span>
              {dateRangeLabel && (
                <span className={`font-f1 ${isComplete ? 'text-green-400/80' : 'text-[#e10600]/80'} uppercase text-xs tracking-[0.15em] font-black italic mt-1`}>
                  {dateRangeLabel}
                </span>
              )}
            </div>

            {isComplete && (
              <div className="text-green-500 bg-green-500/10 p-1 rounded-full shrink-0">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            )}
          </div>

          <div>
            <h2 className="font-f1 text-2xl font-black italic uppercase leading-tight tracking-tight mb-1 group-hover/card:text-[#e10600] transition-colors text-white">
              {race.race_name}
            </h2>
            <p className="text-slate-200 font-black uppercase text-sm md:text-base tracking-widest italic font-f1">
              {race.city_name}
            </p>
          </div>
        </div>

        {/* Circuitschema naadloos in de achtergrond (groter door gestapelde label/datum) */}
        <div className="w-36 h-24 sm:w-48 sm:h-28 shrink-0 flex items-center justify-end overflow-hidden pointer-events-none">
          {circuitSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={circuitSrc}
              alt={`Circuitschema ${race.race_name}`}
              className="w-full h-full object-contain grayscale invert contrast-150 brightness-150 mix-blend-screen opacity-30 group-hover/card:opacity-50 transition-opacity duration-300"
            />
          ) : (
            <span className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-slate-500/60">
              {race.slug || `R${race.round}`}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1 mb-5 relative z-10 border-t border-white/5 pt-4">
        <div className="flex flex-col items-center text-center">
          <span className="text-[11px] text-slate-400 uppercase font-black tracking-wider">FP1</span>
          <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp1_start)}</span>
        </div>

        {race.has_sprint ? (
          <>
            <div className="flex flex-col items-center text-center">
              <span className="text-[11px] text-slate-400 uppercase font-black tracking-wider">SQ</span>
              <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp2_start)}</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="text-[11px] text-slate-400 uppercase font-black tracking-wider">Sprint</span>
              <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.sprint_race_start)}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center text-center">
              <span className="text-[11px] text-slate-400 uppercase font-black tracking-wider">FP2</span>
              <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp2_start)}</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="text-[11px] text-slate-400 uppercase font-black tracking-wider">FP3</span>
              <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.fp3_start)}</span>
            </div>
          </>
        )}

        <div className="flex flex-col items-center text-center">
          <span className="text-[11px] text-slate-400 uppercase font-black tracking-wider">Qualy</span>
          <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.qualifying_start)}</span>
        </div>
        <div className="flex flex-col items-center text-center">
          <span className="text-[11px] text-slate-400 uppercase font-black tracking-wider">Race</span>
          <span className="text-xs text-white font-f1 italic font-bold">{formatSessionTime(race.race_start)}</span>
        </div>
      </div>

      {/* Compactere voorspellingsbalken onderin */}
      <div className="flex gap-3 relative z-10">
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

      <div className="absolute -right-2 -bottom-7 font-f1 text-[120px] md:text-[150px] font-black italic text-white/[0.04] select-none pointer-events-none uppercase leading-none">
        {race.round}
      </div>
    </Link>
  );
}