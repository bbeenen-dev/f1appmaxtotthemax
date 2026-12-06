"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

interface Driver {
  driver_id: string;
  driver_name: string;
  team_id: string;
}

interface Team {
  team_id: string;
  team_name: string;
}

export default function AdminSeasonResultsPage() {
  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<string>("");
  const [selectedTeam, setSelectedTeam] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const [drvRes, teamRes, existingRes] = await Promise.all([
        supabase.from("drivers").select("driver_id, driver_name, team_id").order("driver_name", { ascending: true }),
        supabase.from("teams").select("team_id, team_name").order("team_name", { ascending: true }),
        supabase.from("results_season").select("*").eq("id", 1).maybeSingle(),
      ]);

      if (drvRes.data) setDrivers(drvRes.data);
      if (teamRes.data) setTeams(teamRes.data);

      if (existingRes.data) {
        setSelectedDriver(existingRes.data.driver_champion || "");
        setSelectedTeam(existingRes.data.constructor_champion || "");
      }
      setLoading(false);
    }
    fetchData();
  }, [supabase]);

  const handleSaveAndCalculate = async () => {
    if (!selectedDriver || !selectedTeam) {
      alert("Selecteer eerst zowel de Wereldkampioen Coureur als Constructeur.");
      return;
    }

    setSaving(true);
    try {
      // STAP A: Sla officiële seizoensuitslag op
      const { error: resError } = await supabase
        .from("results_season")
        .upsert(
          {
            id: 1,
            driver_champion: selectedDriver,
            constructor_champion: selectedTeam,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );

      if (resError) throw resError;

      // STAP B: Haal alle seizoensvoorspellingen op
      const { data: allPredictions, error: predError } = await supabase
        .from("predictions_season")
        .select("user_id, driver_champion, constructor_champion");

      if (predError) throw predError;

      // STAP C: Bereken 25 punten per goede voorspelling
      const scoreEntries = (allPredictions || []).map((pred) => {
        const driverPoints = pred.driver_champion === selectedDriver ? 25 : 0;
        const constructorPoints = pred.constructor_champion === selectedTeam ? 25 : 0;

        return {
          user_id: pred.user_id,
          driver_points: driverPoints,
          constructor_points: constructorPoints,
          points: driverPoints + constructorPoints,
          updated_at: new Date().toISOString(),
        };
      });

      // STAP D: Sla scores op
      if (scoreEntries.length > 0) {
        const { error: scoreError } = await supabase
          .from("scores_season")
          .upsert(scoreEntries, { onConflict: "user_id" });

        if (scoreError) throw scoreError;
      }

      alert("Succes! Seizoensuitslag opgeslagen en WK-punten (25 pnt per goed antwoord) verwerkt.");
    } catch (err: any) {
      console.error("Fout:", err);
      alert("Er ging iets mis: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0f111a] flex items-center justify-center font-f1 text-[#005AFF] italic animate-pulse">
        SYNCING SEASON DATA...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f111a] text-white p-4 md:p-8 pb-32 font-f1">
      <div className="max-w-xl mx-auto">
        <div className="mb-8 space-y-6">
          <div className="flex items-center justify-between">
            <button
              onClick={() => router.push("/admin")}
              className="text-slate-500 text-[10px] uppercase hover:text-[#005AFF] transition-all tracking-widest flex items-center gap-2"
            >
              <span>←</span> RACE CONTROL
            </button>
            <span className="text-[10px] text-amber-400 uppercase tracking-widest font-bold">
              25 PNT PER GOED ANTWOORD
            </span>
          </div>

          <h1 className="text-4xl font-black italic uppercase tracking-tighter leading-none">
            WK <span className="text-[#005AFF]">Uitslag</span>
          </h1>
          <p className="text-slate-500 text-[10px] uppercase italic tracking-wider">
            Leg de wereldkampioen bij de coureurs en constructeurs vast.
          </p>
        </div>

        <div className="space-y-6 bg-[#161a23] border border-slate-800 rounded-3xl p-6">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-slate-400 italic tracking-widest ml-1">
              1. Wereldkampioen Coureurs (25 pnt)
            </label>
            <select
              value={selectedDriver}
              onChange={(e) => setSelectedDriver(e.target.value)}
              className="w-full bg-[#0f111a] border border-slate-700 rounded-xl p-4 text-sm italic uppercase text-white focus:outline-none focus:border-[#005AFF] cursor-pointer"
            >
              <option value="">-- Kies Coureur --</option>
              {drivers.map((d) => (
                <option key={d.driver_id} value={d.driver_id}>
                  {d.driver_name} ({d.team_id})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase text-slate-400 italic tracking-widest ml-1">
              2. Wereldkampioen Constructeurs (25 pnt)
            </label>
            <select
              value={selectedTeam}
              onChange={(e) => setSelectedTeam(e.target.value)}
              className="w-full bg-[#0f111a] border border-slate-700 rounded-xl p-4 text-sm italic uppercase text-white focus:outline-none focus:border-[#005AFF] cursor-pointer"
            >
              <option value="">-- Kies Constructeur --</option>
              {teams.map((t) => (
                <option key={t.team_id} value={t.team_name}>
                  {t.team_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-[#0f111a] via-[#0f111a] to-transparent z-[110]">
          <div className="max-w-xl mx-auto">
            <button
              onClick={handleSaveAndCalculate}
              disabled={saving}
              className="w-full bg-[#005AFF] hover:bg-white hover:text-[#005AFF] disabled:opacity-30 text-white font-black italic uppercase py-5 rounded-2xl shadow-[0_10px_30px_rgba(0,90,255,0.3)] transition-all text-sm tracking-widest"
            >
              {saving ? "VERWERKEN..." : "BEVESTIG WK UITSLAG"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}