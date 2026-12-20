import Link from 'next/link'

interface ApiDriver {
  racingNumber?: string
  RacingNumber?: string
  fullName?: string
  FullName?: string
  broadcastName?: string
  BroadcastName?: string
  tla?: string
  Tla?: string
  teamName?: string
  TeamName?: string
  teamColour?: string
  TeamColour?: string
  countryCode?: string
  CountryCode?: string
  headshotUrl?: string
  HeadshotUrl?: string
}

async function getDrivers(): Promise<ApiDriver[]> {
  const baseUrl = process.env.F1_LIVETIMING_API_URL || process.env.NEXT_PUBLIC_F1_LIVETIMING_API_URL
  if (!baseUrl) return []

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/drivers`, {
      next: { revalidate: 3600 }, // 1 uur cachen
    })
    if (!res.ok) return []

    const data = await res.json()
    // Werkt zowel als de API een array teruggeeft als een object keyed op racing number
    if (Array.isArray(data)) return data
    if (data && typeof data === 'object') return Object.values(data) as ApiDriver[]
    return []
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
            {drivers.map((d, idx) => {
              const number = d.racingNumber ?? d.RacingNumber ?? String(idx + 1)
              const name = d.fullName ?? d.FullName ?? d.broadcastName ?? d.BroadcastName ?? 'Onbekend'
              const team = d.teamName ?? d.TeamName ?? '-'
              const tla = d.tla ?? d.Tla ?? ''
              const rawColor = d.teamColour ?? d.TeamColour ?? 'e10600'
              const color = rawColor.startsWith('#') ? rawColor : `#${rawColor}`
              const headshot = d.headshotUrl ?? d.HeadshotUrl

              return (
                <div
                  key={number}
                  className="relative flex items-center gap-4 bg-[#161a23] border border-white/5 rounded-3xl p-4 overflow-hidden"
                  style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                >
                  <div className="w-16 h-16 rounded-2xl bg-black/30 overflow-hidden shrink-0 flex items-center justify-center">
                    {headshot ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={headshot}
                        alt={name}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="text-lg font-black italic text-slate-500">
                        {tla || `#${number}`}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black italic" style={{ color }}>
                        #{number}
                      </span>
                      {tla && (
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                          {tla}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-black italic uppercase tracking-tight text-white truncate">
                      {name}
                    </h2>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400 truncate">
                      {team}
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