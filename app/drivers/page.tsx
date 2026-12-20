import Link from 'next/link'

interface ApiDriver {
  RacingNumber: string
  BroadcastName: string
  FullName: string
  Tla: string
  Line: number
  TeamName: string
  TeamColour: string
  FirstName: string
  LastName: string
  Reference: string
  HeadshotUrl?: string
  PublicIdRight?: string
}

interface DriversApiResponse {
  Drivers?: Record<string, ApiDriver>
  _kf?: boolean
}

async function getDrivers(): Promise<ApiDriver[]> {
  const baseUrl =
    process.env.F1_LIVETIMING_API_URL || process.env.NEXT_PUBLIC_F1_LIVETIMING_API_URL

  if (!baseUrl) return []

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/drivers`, {
      next: { revalidate: 3600 }, // 1 uur cachen
    })
    if (!res.ok) return []

    const data: DriversApiResponse = await res.json()
    if (!data?.Drivers) return []

    return Object.values(data.Drivers)
      .filter((d): d is ApiDriver => Boolean(d && d.RacingNumber))
      .sort((a, b) => a.TeamName.localeCompare(b.TeamName) || a.Line - b.Line)
  } catch (error) {
    console.error('Fout bij ophalen coureurs:', error)
    return []
  }
}

export default async function DriversPage() {
  const drivers = await getDrivers()

  return (
    <div className="min-h-screen bg-[#0f111a] text-white pb-24 font-f1">
      <div className="max-w-4xl mx-auto p-4 md:p-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <span className="text-[10px] font-black italic uppercase tracking-[0.25em] text-[#e10600] block">
              Season 2027 • Line-up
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

        {drivers.length === 0 ? (
          <div className="bg-[#161a23] border border-white/10 rounded-3xl p-8 text-center text-slate-400 italic text-sm">
            Nog geen coureurs beschikbaar via de live-timing API.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {drivers.map((d) => {
              const color = d.TeamColour.startsWith('#')
                ? d.TeamColour
                : `#${d.TeamColour}`

              return (
                <div
                  key={d.RacingNumber}
                  className="relative flex items-center gap-4 bg-[#161a23] border border-white/5 rounded-3xl p-4 overflow-hidden"
                  style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                >
                  <div className="w-16 h-16 rounded-2xl bg-black/30 overflow-hidden shrink-0 flex items-center justify-center">
                    {d.HeadshotUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={d.HeadshotUrl}
                        alt={d.FullName}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="text-lg font-black italic text-slate-500">
                        {d.Tla || `#${d.RacingNumber}`}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black italic" style={{ color }}>
                        #{d.RacingNumber}
                      </span>
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                        {d.Tla}
                      </span>
                    </div>
                    <h2 className="text-lg font-black italic uppercase tracking-tight text-white truncate">
                      {d.FullName}
                    </h2>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400 truncate">
                      {d.TeamName}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}