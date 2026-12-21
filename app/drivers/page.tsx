import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'

interface OpenF1Driver {
  driver_number: number
  broadcast_name: string
  full_name: string
  name_acronym: string
  team_name: string
  team_colour: string
  headshot_url: string | null
  country_code: string | null
}

interface JolpicaStanding {
  position: string
  points: string
  wins: string
  Driver: {
    permanentNumber?: string
    code?: string
    givenName: string
    familyName: string
  }
  Constructors: Array<{ name: string }>
}

interface ReserveDriver {
  id: string
  year: number
  racing_number: string | null
  full_name: string
  tla: string | null
  team_name: string
  team_colour: string
  headshot_url: string | null
  role_label: string | null
}

interface CombinedDriver {
  number: string
  tla: string
  fullName: string
  teamName: string
  teamColour: string
  headshotUrl: string | null
  position?: string
  points?: string
  wins?: string
}

async function getOpenF1Drivers(): Promise<OpenF1Driver[]> {
  try {
    const res = await fetch('https://api.openf1.org/v1/drivers?session_key=latest', {
      next: { revalidate: 3600 },
    })
    if (!res.ok) return []

    const data: OpenF1Driver[] = await res.json()
    if (!Array.isArray(data)) return []

    // Ontdubbel op driver_number
    const unique = new Map<number, OpenF1Driver>()
    data.forEach((d) => {
      if (d.driver_number && !unique.has(d.driver_number)) {
        unique.set(d.driver_number, d)
      }
    })
    return Array.from(unique.values())
  } catch (error) {
    console.error('Fout bij ophalen OpenF1 drivers:', error)
    return []
  }
}

async function getJolpicaStandings(): Promise<JolpicaStanding[]> {
  try {
    const res = await fetch('https://api.jolpi.ca/ergast/f1/current/driverStandings.json', {
      next: { revalidate: 3600 },
      headers: {
        'User-Agent': 'F1PouleApp/1.0',
      },
    })
    if (!res.ok) return []

    const data = await res.json()
    return (
      data?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings ?? []
    )
  } catch (error) {
    console.error('Fout bij ophalen Jolpica standings:', error)
    return []
  }
}

async function getReserveDrivers(year: number): Promise<ReserveDriver[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('reserve_drivers')
    .select('*')
    .eq('year', year)
    .order('team_name', { ascending: true })

  if (error) {
    console.error('Fout bij ophalen reserve-rijders:', error)
    return []
  }
  return data || []
}

function DriverCard({
  number,
  tla,
  fullName,
  teamName,
  teamColour,
  headshotUrl,
  badge,
  stats,
}: {
  number?: string | null
  tla?: string | null
  fullName: string
  teamName: string
  teamColour: string
  headshotUrl?: string | null
  badge?: string | null
  stats?: { position?: string; points?: string; wins?: string }
}) {
  const color = teamColour?.startsWith('#') ? teamColour : `#${teamColour || '64748b'}`

  return (
    <div
      className="relative flex flex-col gap-3 bg-[#161a23] border border-white/5 rounded-3xl p-4 overflow-hidden"
      style={{ borderLeftWidth: '4px', borderLeftColor: color }}
    >
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-black/30 overflow-hidden shrink-0 flex items-center justify-center">
          {headshotUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={headshotUrl}
              alt={fullName}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <span className="text-lg font-black italic text-slate-500">
              {tla || (number ? `#${number}` : 'F1')}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {number && (
              <span className="text-xs font-black italic" style={{ color }}>
                #{number}
              </span>
            )}
            {tla && (
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                {tla}
              </span>
            )}
            {badge && (
              <span className="ml-auto text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/5 text-slate-400 border border-white/10">
                {badge}
              </span>
            )}
          </div>
          <h2 className="text-lg font-black italic uppercase tracking-tight text-white truncate">
            {fullName}
          </h2>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 truncate">
            {teamName}
          </p>
        </div>
      </div>

      {stats && (stats.position || stats.points || stats.wins) && (
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/5 text-center">
          <div>
            <span className="block text-[9px] font-black uppercase tracking-widest text-slate-500">
              WK
            </span>
            <span className="text-sm font-black italic text-white">
              P{stats.position ?? '-'}
            </span>
          </div>
          <div>
            <span className="block text-[9px] font-black uppercase tracking-widest text-slate-500">
              Punten
            </span>
            <span className="text-sm font-black italic text-green-400">
              {stats.points ?? '0'}
            </span>
          </div>
          <div>
            <span className="block text-[9px] font-black uppercase tracking-widest text-slate-500">
              Wins
            </span>
            <span className="text-sm font-black italic text-amber-400">
              {stats.wins ?? '0'}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

export default async function DriversPage() {
  const [openF1Drivers, standings, reserveDrivers] = await Promise.all([
    getOpenF1Drivers(),
    getJolpicaStandings(),
    getReserveDrivers(2027),
  ])

  // Koppel Jolpica WK-stats op TLA (bijv. VER, NOR) of startnummer
  const combinedDrivers: CombinedDriver[] = openF1Drivers
    .map((d) => {
      const match = standings.find(
        (s) =>
          (s.Driver.code && s.Driver.code.toUpperCase() === d.name_acronym?.toUpperCase()) ||
          s.Driver.permanentNumber === String(d.driver_number)
      )

      return {
        number: String(d.driver_number),
        tla: d.name_acronym,
        fullName: d.full_name,
        teamName: d.team_name,
        teamColour: d.team_colour || 'e10600',
        headshotUrl: d.headshot_url,
        position: match?.position,
        points: match?.points,
        wins: match?.wins,
      }
    })
    .sort((a, b) => {
      const posA = a.position ? Number(a.position) : 999
      const posB = b.position ? Number(b.position) : 999
      if (posA !== posB) return posA - posB
      return a.teamName.localeCompare(b.teamName)
    })

  return (
    <div className="min-h-screen bg-[#0f111a] text-white pb-24 font-f1">
      <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-10">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black italic uppercase tracking-[0.25em] text-[#e10600] block">
              Season 2027 • Line-up &amp; Stats
            </span>
            <h1 className="text-3xl md:text-4xl font-black italic uppercase tracking-tighter">
              Coureurs
            </h1>
          </div>
          <Link
            href="/"
            className="bg-white/5 hover:bg-[#e10600] text-white text-[10px] font-black italic uppercase tracking-wider px-4 py-2.5 rounded-xl transition-all"
          >
            ← Terug
          </Link>
        </div>

        {/* VASTE GRID */}
        <section className="space-y-4">
          <h2 className="text-xs font-black italic uppercase tracking-[0.2em] text-slate-400">
            Racecoureurs
          </h2>
          {combinedDrivers.length === 0 ? (
            <div className="bg-[#161a23] border border-white/10 rounded-3xl p-8 text-center text-slate-400 italic text-sm">
              Geen coureurs gevonden via OpenF1.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {combinedDrivers.map((d) => (
                <DriverCard
                  key={d.number}
                  number={d.number}
                  tla={d.tla}
                  fullName={d.fullName}
                  teamName={d.teamName}
                  teamColour={d.teamColour}
                  headshotUrl={d.headshotUrl}
                  stats={{
                    position: d.position,
                    points: d.points,
                    wins: d.wins,
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* RESERVE-RIJDERS */}
        <section className="space-y-4">
          <h2 className="text-xs font-black italic uppercase tracking-[0.2em] text-slate-400">
            Reserve- &amp; Testrijders
          </h2>
          {reserveDrivers.length === 0 ? (
            <div className="bg-[#161a23]/60 border border-white/5 rounded-3xl p-6 text-center text-slate-500 italic text-xs">
              Nog geen reserve-rijders toegevoegd voor 2027.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {reserveDrivers.map((r) => (
                <DriverCard
                  key={r.id}
                  number={r.racing_number}
                  tla={r.tla}
                  fullName={r.full_name}
                  teamName={r.team_name}
                  teamColour={r.team_colour}
                  headshotUrl={r.headshot_url}
                  badge={r.role_label || 'Reserve'}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}