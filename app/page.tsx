import { Suspense } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import NextEventCard from '@/components/nexteventcard'

interface MenuBlock {
  title: string
  subtitle: string
  tag: string
  active: boolean
  href?: string
  customComponent?: 'next-event'
}

const menuBlocks: MenuBlock[] = [
  {
    title: 'Prijzengeld',
    subtitle: 'Pot & uitbetaling 2027',
    tag: '01 • FINANCE',
    active: false,
  },
  {
    title: 'Top 3',
    subtitle: 'Huidige podiumstand',
    tag: '02 • STANDINGS',
    active: false,
  },
  {
    title: 'Next Event',
    subtitle: 'Aftellen naar startlichten',
    tag: '03 • NEXT GP',
    active: true,
    customComponent: 'next-event',
  },
  {
    title: 'Jaarkalender',
    subtitle: 'Alle races van het 2027 seizoen',
    tag: '04 • SCHEDULE',
    active: true,
    href: '/races?year=2027',
  },
  {
    title: 'Coureurs',
    subtitle: 'Grid & teams 2027',
    tag: '05 • LINE-UP',
    active: true,
    href: '/drivers',
  },
  {
    title: 'Deelnemers',
    subtitle: 'Alle spelers in de pool',
    tag: '06 • PADDOCK',
    active: false,
  },
  {
    title: 'Jaarvoorspellingen',
    subtitle: 'WK Coureur & Constructeur',
    tag: '07 • SEASON BET',
    active: false,
  },
  {
    title: '2026',
    subtitle: 'Bekijk eindstand & archief',
    tag: '08 • ARCHIEF',
    active: true,
    href: '/2025-2026',
  },
]

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#0f111a] text-white pb-32 font-f1">
      {/* HERO SECTIE */}
      <div className="relative h-[25vh] w-full overflow-hidden border-b border-slate-800/50">
        <Image
          src="/hero-2026.JPG"
          alt="F1 2027"
          fill
          priority
          className="object-cover brightness-[0.7]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-[#0f111a]" />
        <header className="absolute inset-0 flex flex-col justify-end items-center pb-8 p-4 text-center">
          <h1 className="text-4xl md:text-6xl font-black italic uppercase tracking-tighter leading-none text-white">
            Season 2027
          </h1>
          <p className="text-xl md:text-2xl font-black italic uppercase tracking-tight leading-none text-white mt-1">
            f1 <span className="text-[#e10600]">poule</span>
          </p>
        </header>
      </div>

      {/* NIEUWE 2027 DASHBOARD BLOKKEN */}
      <div className="max-w-4xl mx-auto p-4 md:p-8 -mt-6 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {menuBlocks.map((block) => {
            if (block.customComponent === 'next-event') {
              return (
                <section
                  key={block.title}
                  className="group relative p-[1px] rounded-3xl overflow-hidden shadow-2xl md:col-span-2"
                >
                  <div className="absolute inset-0 bg-[conic-gradient(from_180deg_at_0%_50%,#e10600_0deg,#e10600_40deg,transparent_90deg)] opacity-60 group-hover:opacity-100 transition-opacity" />
                  <div className="relative bg-[#161a23] rounded-[calc(1.5rem-1px)] p-1 border-l-2 border-l-slate-200">
                    <Suspense
                      fallback={
                        <div className="p-4 sm:p-5 min-h-[160px] flex flex-col justify-between rounded-3xl bg-[#161a23] animate-pulse">
                          <div className="flex justify-between items-start gap-2">
                            <div className="space-y-2">
                              <div className="h-4 w-28 rounded bg-white/10" />
                              <div className="h-6 w-48 rounded bg-white/10" />
                              <div className="h-4 w-32 rounded bg-white/5" />
                            </div>
                            <div className="w-44 h-24 sm:w-56 sm:h-28 rounded-2xl bg-white/5" />
                          </div>
                          <div className="grid grid-cols-5 gap-2 pt-4">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <div key={i} className="h-7 rounded bg-white/5" />
                            ))}
                          </div>
                        </div>
                      }
                    >
                      <NextEventCard />
                    </Suspense>
                  </div>
                </section>
              )
            }

            if (block.active && block.href) {
              return (
                <section
                  key={block.title}
                  className="group relative p-[1px] rounded-3xl overflow-hidden shadow-2xl"
                >
                  <div className="absolute inset-0 bg-[conic-gradient(from_180deg_at_0%_50%,#e10600_0deg,#e10600_40deg,transparent_90deg)] opacity-60 group-hover:opacity-100 transition-opacity" />
                  <Link
                    href={block.href}
                    className="relative flex items-center justify-between bg-[#161a23] rounded-[calc(1.5rem-1px)] p-6 transition-colors group-hover:bg-[#1c222d] h-full border-l-2 border-l-slate-200"
                  >
                    <div>
                      <span className="text-[9px] font-black italic uppercase tracking-[0.2em] text-[#e10600] block mb-1">
                        {block.tag}
                      </span>
                      <h2 className="text-2xl font-black italic uppercase text-white leading-tight tracking-tight">
                        {block.title}
                      </h2>
                      <p className="text-slate-400 text-xs font-black uppercase tracking-[0.1em] italic mt-1">
                        {block.subtitle}
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-2xl bg-[#e10600]/10 border border-[#e10600]/30 flex items-center justify-center text-[#e10600] group-hover:bg-[#e10600] group-hover:text-white transition-all font-black italic">
                      →
                    </div>
                  </Link>
                </section>
              )
            }

            return (
              <section
                key={block.title}
                className="relative p-[1px] rounded-3xl overflow-hidden shadow-xl select-none cursor-default"
              >
                <div className="absolute inset-0 bg-[conic-gradient(from_180deg_at_0%_50%,#334155_0deg,#334155_40deg,transparent_90deg)] opacity-30" />
                <div className="relative flex items-center justify-between bg-[#161a23]/80 rounded-[calc(1.5rem-1px)] p-6 border border-white/5 h-full">
                  <div>
                    <span className="text-[9px] font-black italic uppercase tracking-[0.2em] text-slate-500 block mb-1">
                      {block.tag}
                    </span>
                    <h2 className="text-2xl font-black italic uppercase text-slate-300 leading-tight tracking-tight">
                      {block.title}
                    </h2>
                    <p className="text-slate-500 text-xs font-black uppercase tracking-[0.1em] italic mt-1">
                      {block.subtitle}
                    </p>
                  </div>
                  <span className="text-[9px] font-black italic uppercase tracking-widest text-slate-500 bg-white/5 px-3 py-1.5 rounded-xl border border-white/5">
                    2027
                  </span>
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}