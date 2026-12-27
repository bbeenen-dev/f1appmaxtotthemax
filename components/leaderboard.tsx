"use client";

import { useEffect, useState, Fragment } from "react";
import { createBrowserClient } from "@supabase/ssr";

export const dynamic = "force-dynamic";

// --- Interfaces ---
interface CircuitRef {
  slug?: string | null;
}

interface RaceInfo {
  id: number;
  year: number;
  has_sprint: boolean;
  race_start: string;
  status: string;
  circuits?: CircuitRef | CircuitRef[] | null;
}

interface LeaderboardEntry {
  user_id: string;
  nickname: string;
  urer_name: string;
  trophy?: "gold" | "silver" | "bronze" | string | null;
  grand_total: number;
  season?: {
    driver_points?: number;
    constructor_points?: number;
  };
  scores: {
    [raceId: number]: { q?: number; r?: number; s?: number };
  };
}

interface LeaderboardProps {
  year?: number;
}

function getRaceSlug(race: RaceInfo): string {
  const circuit = Array.isArray(race.circuits) ? race.circuits[0] : race.circuits;
  return (circuit?.slug || `R${race.id}`).toUpperCase();
}

function TrophyIcon({ type }: { type: "gold" | "silver" | "bronze" }) {
  const styles = {
    gold: {
      label: "1e prijs - Gouden beker",
      classes: "text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.5)]",
    },
    silver: {
      label: "2e prijs - Zilveren beker",
      classes: "text-slate-300 drop-shadow-[0_0_5px_rgba(203,213,225,0.35)]",
    },
    bronze: {
      label: "3e prijs - Koperen beker",
      classes: "text-amber-600 drop-shadow-[0_0_5px_rgba(217,119,6,0.45)]",
    },
  }[type];

  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-label={styles.label}
      className={`w-3.5 h-3.5 shrink-0 ${styles.classes}`}
    >
      <path d="M5 3a1 1 0 0 0-1 1v2a5 5 0 0 0 4 4.9V13a3.001 3.001 0 0 0 2 2.83V18H8a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1a1 1 0 0 0-1-1h-2v-2.17A3.001 3.001 0 0 0 16 13v-2.1A5 5 0 0 0 20 6V4a1 1 0 0 0-1-1H5Zm1 2h2v3.87A3.003 3.003 0 0 1 6 6V5Zm10 3.87V5h2v1a3.003 3.003 0 0 1-2 2.87Z" />
    </svg>
  );
}

export default function Leaderboard({ year = 2027 }: LeaderboardProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [activeRaces, setActiveRaces] = useState<RaceInfo[]>([]);
  const [hasSeasonResults, setHasSeasonResults] = useState(false);
  const [loading, setLoading] = useState(true);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    let isCancelled = false;

    async function fetchFullLeaderboard() {
      setLoading(true);

      // Haal alle races van het geselecteerde seizoen op incl. slug via circuits-join
      const { data: races, error: racesError } = await supabase
        .from("races")
        .select(`
          id,
          year,
          has_sprint,
          race_start,
          status,
          circuits (
            slug
          )
        `)
        .eq("year", year)
        .order("race_start", { ascending: true });

      if (racesError) {
        console.error("Leaderboard races query error:", racesError);
      }

      const seasonRaces = (races as RaceInfo[] | null) || [];
      const seasonRaceIds = seasonRaces.map((r) => r.id);

      const { data: board, error: boardError } = await supabase
        .from("leaderboard")
        .select("user_id, nickname, urer_name, trophy, grand_total")
        .order("grand_total", { ascending: false });

      if (boardError) {
        console.error("Leaderboard view query error:", boardError);
      }

      if (seasonRaceIds.length === 0) {
        if (!isCancelled) {
          setActiveRaces([]);
          setHasSeasonResults(false);
          setEntries([]);
          setLoading(false);
        }
        return;
      }

      const [qScores, rScores, sScores, seasonScores] = await Promise.all([
        supabase
          .from("scores_qualifying")
          .select("user_id, race_id, points")
          .in("race_id", seasonRaceIds),
        supabase
          .from("scores_race")
          .select("user_id, race_id, points")
          .in("race_id", seasonRaceIds),
        supabase
          .from("scores_sprint")
          .select("user_id, race_id, points")
          .in("race_id", seasonRaceIds),
        supabase
          .from("scores_season")
          .select("user_id, driver_points, constructor_points, year")
          .eq("year", year),
      ]);

      const seasonActive = (seasonScores.data?.length ?? 0) > 0;
      if (!isCancelled) {
        setHasSeasonResults(seasonActive);
      }

      // Ontdubbel op user_id om dubbele rijen uit de leaderboard-bron te voorkomen
      const uniqueBoardMap = new Map<string, NonNullable<typeof board>[number]>();
      (board || []).forEach((row) => {
        const existing = uniqueBoardMap.get(row.user_id);
        if (!existing || (row.grand_total ?? 0) > (existing.grand_total ?? 0)) {
          uniqueBoardMap.set(row.user_id, row);
        }
      });
      const uniqueBoard = Array.from(uniqueBoardMap.values()).sort(
        (a, b) => (b.grand_total ?? 0) - (a.grand_total ?? 0)
      );

      if (uniqueBoard.length > 0 && seasonRaces.length > 0) {
        const filteredRaces = seasonRaces.filter((race) => {
          const hasQ = qScores.data?.some((s) => s.race_id === race.id);
          const hasR = rScores.data?.some((s) => s.race_id === race.id);
          const hasS = sScores.data?.some((s) => s.race_id === race.id);
          return hasQ || hasR || hasS;
        });

        if (!isCancelled) {
          setActiveRaces([...filteredRaces].reverse());
        }

        const fullEntries: LeaderboardEntry[] = uniqueBoard.map((player) => {
          const playerScores: LeaderboardEntry["scores"] = {};
          filteredRaces.forEach((race) => {
            playerScores[race.id] = {
              q: qScores.data?.find(
                (s) => s.user_id === player.user_id && s.race_id === race.id
              )?.points,
              r: rScores.data?.find(
                (s) => s.user_id === player.user_id && s.race_id === race.id
              )?.points,
              s: sScores.data?.find(
                (s) => s.user_id === player.user_id && s.race_id === race.id
              )?.points,
            };
          });

          const playerSeason = seasonScores.data?.find(
            (s) => s.user_id === player.user_id
          );

          return {
            ...player,
            season: playerSeason
              ? {
                  driver_points: playerSeason.driver_points,
                  constructor_points: playerSeason.constructor_points,
                }
              : undefined,
            scores: playerScores,
          };
        });

        if (!isCancelled) {
          setEntries(fullEntries);
        }
      } else if (!isCancelled) {
        setActiveRaces([]);
        setEntries([]);
      }

      if (!isCancelled) {
        setLoading(false);
      }
    }

    fetchFullLeaderboard();
    return () => {
      isCancelled = true;
    };
  }, [supabase, year]);

  if (loading)
    return (
      <div className="bg-[#161a23] rounded-3xl p-10 text-center animate-pulse text-slate-500 uppercase italic text-xs border border-white/5 font-f1">
        WK Matrix opbouwen ({year})...
      </div>
    );

  return (
    <section className="group relative p-[1px] rounded-3xl shadow-2xl">
      <div className="absolute inset-0 rounded-3xl bg-[conic-gradient(from_180deg_at_50%_50%,#e10600_0deg,#e10600_40deg,transparent_90deg)] opacity-40 pointer-events-none" />

      <div className="relative bg-[#161a23] rounded-[calc(1.5rem-1px)] border border-white/5 transition-all">
        <div className="p-4 pb-2 border-b border-white/5">
          <h2 className="font-f1 text-xl font-black italic uppercase tracking-tighter text-white leading-none">
            F1 <span className="text-[#e10600]">Stand</span>{" "}
            <span className="text-slate-500 text-sm">{year}</span>
          </h2>
          <p className="text-[9px] text-slate-500 uppercase font-bold mt-1 tracking-widest italic">
            Meest recente resultaten vooraan • Scroll horizontaal voor alle races
          </p>
        </div>

        {entries.length === 0 ? (
          <div className="p-8 text-center text-slate-500 font-f1 italic text-xs uppercase tracking-wider">
            Nog geen resultaten beschikbaar voor {year}.
          </div>
        ) : (
          <div className="w-full max-w-full overflow-x-auto pb-2">
            <table className="w-full text-left border-separate border-spacing-0 min-w-max">
              <thead>
                <tr className="bg-white/5 text-[10px] font-f1 uppercase tracking-widest text-slate-400">
                  <th className="sticky left-0 z-30 bg-[#1c212c] py-2 px-2 font-black w-8 text-center border-b border-white/5">#</th>
                  <th className="sticky left-8 z-30 bg-[#1c212c] py-2 px-4 font-black min-w-[136px] border-b border-white/5">NAAM</th>
                  <th className="sticky left-[168px] z-30 bg-[#222834] py-2 px-3 text-center font-black text-green-400 border-b border-white/5 border-r-2 border-green-500/50 shadow-[4px_0_10px_-2px_rgba(0,0,0,0.5)]">TOT</th>

                  {hasSeasonResults && (
                    <th
                      colSpan={2}
                      className="py-2 px-2 text-center border-l border-white/10 font-black text-amber-400 bg-amber-500/10 border-b border-white/5 text-[11px] tracking-tighter"
                    >
                      WK
                    </th>
                  )}

                  {activeRaces.map((race) => (
                    <th
                      key={race.id}
                      colSpan={race.has_sprint ? 3 : 2}
                      className="py-2 px-2 text-center border-l border-white/10 font-black text-white bg-black/20 border-b border-white/5 text-[11px] tracking-tighter"
                    >
                      {getRaceSlug(race)}
                    </th>
                  ))}
                </tr>
                <tr className="text-[11px] font-f1 uppercase text-slate-500 bg-black/10">
                  <th className="sticky left-0 z-30 bg-[#1c212c] border-b border-white/5"></th>
                  <th className="sticky left-8 z-30 bg-[#1c212c] border-b border-white/5"></th>
                  <th className="sticky left-[168px] z-30 bg-[#222834] border-b border-white/5 border-r-2 border-green-500/50"></th>

                  {hasSeasonResults && (
                    <Fragment>
                      <th className="py-1 text-center border-l border-white/10 w-10 text-amber-400 border-b border-white/5 font-black text-xs">C</th>
                      <th className="py-1 text-center w-10 text-amber-400 border-b border-white/5 font-black text-xs">T</th>
                    </Fragment>
                  )}

                  {activeRaces.map((race) => (
                    <Fragment key={`sub-${race.id}`}>
                      {race.has_sprint && (
                        <th className="py-1 text-center border-l border-white/10 w-10 text-orange-400 border-b border-white/5 font-black text-xs">S</th>
                      )}
                      <th className={`py-1 text-center w-10 border-b border-white/5 font-black text-xs ${!race.has_sprint ? "border-l border-white/10" : ""}`}>
                        Q
                      </th>
                      <th className="py-1 text-center w-10 border-b border-white/5 font-black text-xs text-white">R</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5">
                {entries.map((index_entry, index) => (
                  <tr key={index_entry.user_id} className="hover:bg-white/5 transition-colors group">
                    <td className="sticky left-0 z-10 bg-[#161a23] py-2 px-2 text-center border-b border-white/5 group-hover:bg-[#1c222d]">
                      <span
                        className={`font-f1 italic font-black text-[10px] ${
                          index === 0 ? "text-yellow-500" : index === 1 ? "text-slate-300" : index === 2 ? "text-orange-400" : "text-slate-600"
                        }`}
                      >
                        {index + 1}
                      </span>
                    </td>
                    <td className="sticky left-8 z-10 bg-[#161a23] py-2 px-4 border-b border-white/5 group-hover:bg-[#1c222d]">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <p className="font-f1 font-black italic uppercase text-[11px] tracking-tight text-white">
                          {index_entry.nickname || index_entry.urer_name || "Coureur"}
                        </p>
                        {(index_entry.trophy === "gold" ||
                          index_entry.trophy === "silver" ||
                          index_entry.trophy === "bronze") && (
                          <TrophyIcon type={index_entry.trophy} />
                        )}
                      </div>
                    </td>
                    <td className="sticky left-[168px] z-10 bg-[#1c212c] py-2 px-3 text-center font-f1 font-black italic text-xs text-green-400 border-b border-white/5 border-r-2 border-green-500/50 group-hover:bg-[#222834] shadow-[4px_0_10px_-2px_rgba(0,0,0,0.5)]">
                      {index_entry.grand_total || 0}
                    </td>

                    {hasSeasonResults && (
                      <Fragment>
                        <td
                          className={`py-2 text-center border-l border-white/5 text-xs font-black italic border-b border-white/5 bg-amber-500/5 ${
                            (index_entry.season?.driver_points ?? 0) > 0 ? "text-amber-400" : "text-slate-500"
                          }`}
                        >
                          {index_entry.season?.driver_points ?? "-"}
                        </td>
                        <td
                          className={`py-2 text-center text-xs font-black italic border-b border-white/5 bg-amber-500/5 ${
                            (index_entry.season?.constructor_points ?? 0) > 0 ? "text-amber-400" : "text-slate-500"
                          }`}
                        >
                          {index_entry.season?.constructor_points ?? "-"}
                        </td>
                      </Fragment>
                    )}

                    {activeRaces.map((race) => {
                      const s = index_entry.scores[race.id];
                      return (
                        <Fragment key={`cell-${index_entry.user_id}-${race.id}`}>
                          {race.has_sprint && (
                            <td className="py-2 text-center border-l border-white/5 text-xs text-slate-400 font-black italic border-b border-white/5">
                              {s?.s ?? "-"}
                            </td>
                          )}
                          <td
                            className={`py-2 text-center text-xs text-slate-400 font-black italic border-b border-white/5 ${
                              !race.has_sprint ? "border-l border-white/5" : ""
                            }`}
                          >
                            {s?.q ?? "-"}
                          </td>
                          <td className="py-2 text-center text-sm text-white font-black bg-white/5 italic border-b border-white/5">
                            {s?.r ?? "-"}
                          </td>
                        </Fragment>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="bg-black/20 p-2 rounded-b-[calc(1.5rem-1px)]">
          <p className="text-[9px] text-slate-600 uppercase font-black italic text-right px-4 tracking-widest">
            {hasSeasonResults ? "C = WK Coureur | T = WK Team | " : ""}S = Sprint | Q = Qualy | R = Race
          </p>
        </div>
      </div>
    </section>
  );
}