"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";

interface Driver {
    driver_id: string;
    driver_name: string;
    team_id: string;
    Order?: number;
    headshot_url?: string | null;
    team_colour?: string | null;
    tla?: string | null;
}

interface OpenF1Driver {
    driver_number: number;
    full_name: string;
    broadcast_name?: string;
    name_acronym?: string;
    team_name?: string;
    team_colour?: string | null;
    headshot_url?: string | null;
}

interface RaceData {
    sprint_race_start: string | null;
    qualifying_start: string | null;
    race_start: string | null;
    race_name?: string;
    city_name?: string;
    circuit_id?: string | null;
    [key: string]: any;
}

interface QualiResultRow {
    position: number;
    driver_id: string;
    q_time?: string | null;
}

interface FP3ResultRow {
    position: number;
    driver_id: string;
    lap_time?: string | null;
}

interface CircuitHistoryRow {
    id: string;
    season: number;
    winner_name: string;
    pole_name?: string | null;
    fastest_lap_name?: string | null;
}

type SlideKey = "predict" | "history" | "qualy22" | "fp3";

const SLIDES: Array<{ key: SlideKey; label: string; short: string }> = [
    { key: "predict", label: "Predict", short: "01" },
    { key: "history", label: "Last 3 Races", short: "02" },
    { key: "qualy22", label: "Quali Top 22", short: "03" },
    { key: "fp3", label: "FP3", short: "04" },
];

function normalizeName(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function formatTeamColour(colour?: string | null): string {
    if (!colour) return "#e10600";
    const clean = colour.replace(/^#/, "").trim();
    return clean ? `#${clean}` : "#e10600";
}

export default function PredictionPage() {
    const params = useParams();
    const raceId = params.id;
    const type = params.type;
    const router = useRouter();

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const [drivers, setDrivers] = useState<Driver[]>([]);
    const [race, setRace] = useState<RaceData | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [isPastDeadline, setIsPastDeadline] = useState(false);

    // Carrousel state
    const carouselRef = useRef<HTMLDivElement | null>(null);
    const [activeSlide, setActiveSlide] = useState<number>(0);
    const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

    // Voorbereide data-states voor toekomstige Supabase-tabellen
    const [circuitHistory, setCircuitHistory] = useState<CircuitHistoryRow[]>([]);
    const [qualy22Order, setQualy22Order] = useState<QualiResultRow[]>([]);
    const [fp3Order, setFp3Order] = useState<FP3ResultRow[]>([]);

    const config = useMemo(() => {
        const configMap: Record<string, { title: string; limit: number; table: string; field: string; timeField: string }> = {
            sprint: {
                title: "Sprint Top 8",
                limit: 8,
                table: "predictions_sprint",
                field: "top_8_drivers",
                timeField: "sprint_race_start",
            },
            qualy: {
                title: "Qualifying Top 3",
                limit: 3,
                table: "predictions_qualifying",
                field: "top_3_drivers",
                timeField: "qualifying_start",
            },
            race: {
                title: "Grand Prix Top 10",
                limit: 10,
                table: "predictions_race",
                field: "top_10_drivers",
                timeField: "race_start",
            },
        };
        return configMap[type as string] || configMap.race;
    }, [type]);

    const driverMap = useMemo(() => {
        const map = new Map<string, Driver>();
        drivers.forEach((d) => map.set(d.driver_id, d));
        return map;
    }, [drivers]);

    const goToSlide = (targetIndex: number) => {
        const wrapped = ((targetIndex % SLIDES.length) + SLIDES.length) % SLIDES.length;
        setActiveSlide(wrapped);
        if (carouselRef.current) {
            carouselRef.current.scrollTo({
                left: wrapped * carouselRef.current.clientWidth,
                behavior: "smooth",
            });
        }
    };

    const handleCarouselScroll = () => {
        const el = carouselRef.current;
        if (!el || el.clientWidth === 0) return;
        const index = Math.round(el.scrollLeft / el.clientWidth);
        if (index !== activeSlide && index >= 0 && index < SLIDES.length) {
            setActiveSlide(index);
        }
    };

    useEffect(() => {
        const checkStatus = () => {
            if (race && race[config.timeField]) {
                const deadline = new Date(race[config.timeField]);
                if (new Date() > deadline) {
                    setIsPastDeadline(true);
                }
            }
        };

        const timer = setInterval(checkStatus, 30000);
        checkStatus();

        return () => clearInterval(timer);
    }, [race, config.timeField]);

    useEffect(() => {
        let isMounted = true;

        async function fetchData() {
            const { data: raceData } = await supabase
                .from("races")
                .select("*")
                .eq("id", raceId)
                .single();

            if (raceData && isMounted) {
                setRace(raceData);
                if (raceData[config.timeField]) {
                    const deadline = new Date(raceData[config.timeField]);
                    if (new Date() > deadline) {
                        setIsPastDeadline(true);
                    }
                }
            }

            const [driversRes, openF1Res] = await Promise.all([
                supabase
                    .from("drivers")
                    .select("driver_id, driver_name, team_id, Order")
                    .eq("active", true)
                    .order("Order", { ascending: true }),
                fetch("/api/drivers-meta")
                    .then((res) => (res.ok ? res.json() : []))
                    .catch(() => [] as OpenF1Driver[]),
            ]);

            const openF1List: OpenF1Driver[] = Array.isArray(openF1Res) ? openF1Res : [];
            const byNumber = new Map<string, OpenF1Driver>();
            const byName = new Map<string, OpenF1Driver>();

            openF1List.forEach((entry) => {
                if (entry.driver_number != null) {
                    byNumber.set(String(entry.driver_number), entry);
                }
                if (entry.full_name) {
                    byName.set(normalizeName(entry.full_name), entry);
                }
                if (entry.broadcast_name) {
                    byName.set(normalizeName(entry.broadcast_name), entry);
                }
            });

            const enrichedDrivers: Driver[] = (driversRes.data || []).map((d) => {
                const match =
                    byNumber.get(String(d.driver_id)) ||
                    byName.get(normalizeName(d.driver_name)) ||
                    openF1List.find((entry) => {
                        const normFull = normalizeName(entry.full_name || "");
                        const parts = normalizeName(d.driver_name).split(" ");
                        const lastName = parts[parts.length - 1];
                        return lastName && normFull.includes(lastName);
                    });

                return {
                    ...d,
                    headshot_url: match?.headshot_url ?? null,
                    team_colour: match?.team_colour ?? null,
                    tla: match?.name_acronym ?? null,
                };
            });

            // Voorlopige fallback voor slides 2, 3 en 4 totdat de Supabase-tabellen zijn gekoppeld
            if (isMounted && enrichedDrivers.length > 0) {
                setQualy22Order(
                    enrichedDrivers.slice(0, 22).map((d, idx) => ({
                        position: idx + 1,
                        driver_id: d.driver_id,
                        q_time: null,
                    }))
                );
                setFp3Order(
                    enrichedDrivers.slice(0, 22).map((d, idx) => ({
                        position: idx + 1,
                        driver_id: d.driver_id,
                        lap_time: null,
                    }))
                );
                setCircuitHistory([]);
            }

            const { data: { session } } = await supabase.auth.getSession();

            if (session?.user && isMounted) {
                const { data: existingPred } = await supabase
                    .from(config.table)
                    .select("*")
                    .eq("race_id", raceId)
                    .eq("user_id", session.user.id)
                    .maybeSingle();

                if (existingPred && enrichedDrivers.length > 0) {
                    const savedIds = existingPred[config.field] as string[];

                    if (savedIds) {
                        const reordered = [...enrichedDrivers].sort((a, b) => {
                            const indexA = savedIds.indexOf(a.driver_id);
                            const indexB = savedIds.indexOf(b.driver_id);
                            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
                            if (indexA !== -1) return -1;
                            if (indexB !== -1) return 1;
                            return 0;
                        });
                        setDrivers(reordered);
                    } else {
                        setDrivers(enrichedDrivers);
                    }
                } else {
                    setDrivers(enrichedDrivers);
                }
            } else if (isMounted) {
                setDrivers(enrichedDrivers);
            }

            if (isMounted) {
                setLoading(false);
            }
        }

        fetchData();
        return () => {
            isMounted = false;
        };
    }, [raceId, config, supabase]);

    const onDragEnd = (result: DropResult) => {
        if (!result.destination || isPastDeadline) return;
        const items = Array.from(drivers);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);
        setDrivers(items);
    };

    const handleCopyQualyToPrediction = () => {
        if (isPastDeadline || qualy22Order.length === 0) return;

        const qualyIds = qualy22Order.map((row) => row.driver_id);
        const reordered = [...drivers].sort((a, b) => {
            const indexA = qualyIds.indexOf(a.driver_id);
            const indexB = qualyIds.indexOf(b.driver_id);
            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
            if (indexA !== -1) return -1;
            if (indexB !== -1) return 1;
            return 0;
        });

        setDrivers(reordered);
        setCopyFeedback("Quali-volgorde gekopieerd naar Predict");
        goToSlide(0);
        setTimeout(() => setCopyFeedback(null), 2500);
    };

    const handleSave = async () => {
        const now = new Date();
        if (race && race[config.timeField]) {
            const deadline = new Date(race[config.timeField]);
            if (now > deadline) {
                setIsPastDeadline(true);
                alert("Te laat! De sessie is gestart.");
                return;
            }
        }

        setSaving(true);
        const { data: { session } } = await supabase.auth.getSession();

        if (!session?.user) {
            alert("Je moet ingelogd zijn.");
            setSaving(false);
            return;
        }

        const topDriversIds = drivers.slice(0, config.limit).map((d) => d.driver_id);

        const payload = {
            user_id: session.user.id,
            race_id: parseInt(raceId as string),
            [config.field]: topDriversIds,
            updated_at: new Date().toISOString(),
        };

        const { error } = await supabase
            .from(config.table)
            .upsert(payload, { onConflict: "user_id, race_id" });

        if (error) {
            alert("Fout bij opslaan: " + error.message);
        } else {
            router.push(`/races/${raceId}`);
            router.refresh();
        }
        setSaving(false);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#0f111a] flex items-center justify-center font-f1 text-[#e10600] italic animate-pulse">
                SYNCING WITH PIT WALL...
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0f111a] text-white pb-32">
            <div className="max-w-xl mx-auto">
                {/* Sticky Header + Slide Tabs */}
                <div className="sticky top-0 z-[100] bg-[#0f111a]/95 backdrop-blur-md pt-4 pb-4 px-4 md:px-6 border-b border-slate-800">
                    <div className="flex items-center justify-between gap-4 mb-3">
                        <header>
                            <button
                                onClick={() => router.back()}
                                className="group flex items-center gap-2 text-slate-500 text-[10px] font-f1 uppercase mb-1.5 tracking-widest hover:text-[#e10600] transition-colors"
                            >
                                <span className="text-lg leading-none">←</span> Terug
                            </button>
                            <h1 className="font-f1 text-2xl font-black italic uppercase tracking-tighter leading-none">
                                Predict <span className="text-[#e10600]">{type}</span>
                            </h1>
                            {isPastDeadline && (
                                <p className="text-[#e10600] font-f1 italic text-[10px] uppercase mt-1.5 animate-pulse">
                                    🔒 Sessie gestart - Gesloten
                                </p>
                            )}
                        </header>

                        {!isPastDeadline ? (
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="flex-shrink-0 bg-[#e10600] hover:bg-white hover:text-[#e10600] disabled:opacity-30 text-white font-f1 font-black italic uppercase px-5 py-3 rounded-xl shadow-lg transition-all duration-300 tracking-widest text-[10px]"
                            >
                                {saving ? "Storing..." : "Bevestigen"}
                            </button>
                        ) : (
                            <div className="bg-slate-900 border border-slate-800 text-slate-500 font-f1 font-black italic uppercase px-4 py-3 rounded-xl text-[10px]">
                                Gesloten
                            </div>
                        )}
                    </div>

                    {/* Carrousel navigatiebalk */}
                    <div className="grid grid-cols-4 gap-1.5 bg-[#161a23] p-1 rounded-xl border border-slate-800/80">
                        {SLIDES.map((slide, idx) => {
                            const isActive = activeSlide === idx;
                            return (
                                <button
                                    key={slide.key}
                                    type="button"
                                    onClick={() => goToSlide(idx)}
                                    className={`py-2 px-1.5 rounded-lg text-[10px] font-f1 font-black italic uppercase tracking-wider transition-all truncate ${
                                        isActive
                                            ? "bg-[#e10600] text-white shadow"
                                            : "text-slate-400 hover:text-white"
                                    }`}
                                >
                                    {slide.label}
                                </button>
                            );
                        })}
                    </div>

                    {copyFeedback && (
                        <p className="text-emerald-400 font-f1 italic text-[10px] uppercase mt-2 tracking-wider">
                            ✓ {copyFeedback}
                        </p>
                    )}
                </div>

                {/* Horizontale Swipe Carrousel */}
                <div
                    ref={carouselRef}
                    onScroll={handleCarouselScroll}
                    className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar"
                >
                    {/* SLIDE 1: PREDICT (bestaande drag-and-drop) */}
                    <section className="w-full flex-shrink-0 snap-start px-4 md:px-6 pt-6">
                        <DragDropContext onDragEnd={onDragEnd}>
                            <Droppable droppableId="drivers" isDropDisabled={isPastDeadline}>
                                {(provided) => (
                                    <div
                                        {...provided.droppableProps}
                                        ref={provided.innerRef}
                                        className={`space-y-3 touch-pan-y ${isPastDeadline ? "opacity-60 grayscale-[0.5]" : ""}`}
                                    >
                                        {drivers.map((driver, index) => {
                                            const isInPointsZone = index < config.limit;
                                            const isLastPointPos = index === config.limit - 1;
                                            const accentColor = formatTeamColour(driver.team_colour);
                                            const fallbackCode =
                                                driver.tla ||
                                                driver.driver_name
                                                    .split(" ")
                                                    .pop()
                                                    ?.slice(0, 3)
                                                    .toUpperCase() ||
                                                `#${driver.driver_id}`;

                                            return (
                                                <div key={driver.driver_id}>
                                                    <Draggable
                                                        draggableId={driver.driver_id}
                                                        index={index}
                                                        isDragDisabled={isPastDeadline}
                                                    >
                                                        {(provided, snapshot) => (
                                                            <div
                                                                ref={provided.innerRef}
                                                                {...provided.draggableProps}
                                                                {...(isPastDeadline ? {} : provided.dragHandleProps)}
                                                                style={{
                                                                    ...provided.draggableProps.style,
                                                                    borderLeftWidth: "4px",
                                                                    borderLeftColor: accentColor,
                                                                }}
                                                                className={`relative flex items-center gap-3 p-3 rounded-xl border transition-all duration-200 ${
                                                                    snapshot.isDragging
                                                                        ? "bg-[#1c222d] border-[#e10600] scale-[1.02] z-50 shadow-2xl"
                                                                        : isInPointsZone
                                                                            ? "bg-[#161a23] border-slate-700/50 shadow-lg"
                                                                            : "bg-[#161a23] border-slate-800/40"
                                                                }`}
                                                            >
                                                                <div
                                                                    className={`w-7 text-center font-f1 font-black italic text-lg shrink-0 ${
                                                                        isInPointsZone ? "text-white" : "text-slate-700"
                                                                    }`}
                                                                >
                                                                    {index + 1}
                                                                </div>

                                                                <div className="w-12 h-12 rounded-xl bg-black/30 overflow-hidden shrink-0 flex items-center justify-center border border-white/10">
                                                                    {driver.headshot_url ? (
                                                                        // eslint-disable-next-line @next/next/no-img-element
                                                                        <img
                                                                            src={driver.headshot_url}
                                                                            alt={driver.driver_name}
                                                                            className="w-full h-full object-cover object-top"
                                                                        />
                                                                    ) : (
                                                                        <span className="text-xs font-black italic text-slate-400">
                                                                            {fallbackCode}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <div className="flex-1 min-w-0">
                                                                    <p className="font-f1 font-black uppercase italic text-base tracking-tight text-white truncate">
                                                                        {driver.driver_name}
                                                                    </p>
                                                                    <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest italic truncate">
                                                                        {driver.team_id}
                                                                    </p>
                                                                </div>

                                                                {!isPastDeadline && (
                                                                    <div className="text-slate-500 shrink-0 touch-none">
                                                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                            <path
                                                                                strokeLinecap="round"
                                                                                strokeLinejoin="round"
                                                                                strokeWidth={2}
                                                                                d="M4 8h16M4 16h16"
                                                                            />
                                                                        </svg>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </Draggable>
                                                    {isLastPointPos && (
                                                        <div className="my-6 flex items-center gap-4">
                                                            <div className="h-[1px] flex-grow bg-gradient-to-r from-transparent via-[#e10600] to-transparent opacity-50" />
                                                            <span className="text-[8px] font-f1 font-black italic text-[#e10600] uppercase tracking-widest opacity-70">
                                                                Points Cut-off
                                                            </span>
                                                            <div className="h-[1px] flex-grow bg-gradient-to-r from-transparent via-[#e10600] to-transparent opacity-50" />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        {provided.placeholder}
                                    </div>
                                )}
                            </Droppable>
                        </DragDropContext>
                    </section>

                    {/* SLIDE 2: STATISTIEKEN LAATSTE 3 RACES */}
                    <section className="w-full flex-shrink-0 snap-start px-4 md:px-6 pt-6 space-y-4">
                        <div className="bg-[#161a23] border border-slate-800 rounded-2xl p-5">
                            <p className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-[#e10600]">
                                Circuit Historie
                            </p>
                            <h2 className="font-f1 text-xl font-black italic uppercase mt-1">
                                Laatste 3 Races — {race?.race_name || "Circuit"}
                            </h2>
                            <p className="text-xs text-slate-400 mt-2">
                                Klaar voor koppeling met Supabase (bijv. tabel <code className="text-slate-200">circuit_race_history</code>).
                            </p>
                        </div>

                        {circuitHistory.length === 0 ? (
                            <div className="space-y-3">
                                {[1, 2, 3].map((edition) => (
                                    <div
                                        key={edition}
                                        className="bg-[#161a23]/80 border border-slate-800/70 rounded-xl p-4 flex items-center justify-between"
                                    >
                                        <div>
                                            <p className="font-f1 font-black italic uppercase text-sm text-slate-300">
                                                Editie #{edition}
                                            </p>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                Nog geen Supabase-data gekoppeld
                                            </p>
                                        </div>
                                        <span className="text-[10px] font-f1 italic uppercase text-slate-500">
                                            Pending
                                        </span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {circuitHistory.slice(0, 3).map((item) => (
                                    <div
                                        key={item.id}
                                        className="bg-[#161a23] border border-slate-800 rounded-xl p-4"
                                    >
                                        <p className="font-f1 font-black italic uppercase text-sm text-white">
                                            {item.season} — Winnaar: {item.winner_name}
                                        </p>
                                        {item.pole_name && (
                                            <p className="text-xs text-slate-400 mt-1">Pole: {item.pole_name}</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex justify-between pt-2">
                            <button
                                type="button"
                                onClick={() => goToSlide(0)}
                                className="text-xs font-f1 italic uppercase text-slate-400 hover:text-white"
                            >
                                ← Predict
                            </button>
                            <button
                                type="button"
                                onClick={() => goToSlide(2)}
                                className="text-xs font-f1 italic uppercase text-[#e10600] hover:text-white"
                            >
                                Quali Top 22 →
                            </button>
                        </div>
                    </section>

                    {/* SLIDE 3: QUALIFYING TOP 22 + KOPIEERKNOP */}
                    <section className="w-full flex-shrink-0 snap-start px-4 md:px-6 pt-6 space-y-4">
                        <div className="bg-[#161a23] border border-slate-800 rounded-2xl p-5 flex items-center justify-between gap-3">
                            <div>
                                <p className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-[#e10600]">
                                    Grid Referentie
                                </p>
                                <h2 className="font-f1 text-xl font-black italic uppercase mt-1">
                                    Qualifying Top 22
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={handleCopyQualyToPrediction}
                                disabled={isPastDeadline || qualy22Order.length === 0}
                                className="bg-[#e10600] hover:bg-white hover:text-[#e10600] disabled:opacity-40 text-white font-f1 font-black italic uppercase px-4 py-2.5 rounded-xl text-[10px] tracking-wider transition-colors shrink-0"
                            >
                                Kopieer naar Predict
                            </button>
                        </div>

                        <div className="space-y-2">
                            {qualy22Order.map((row) => {
                                const driver = driverMap.get(row.driver_id);
                                if (!driver) return null;
                                return (
                                    <div
                                        key={`q22-${row.driver_id}`}
                                        style={{ borderLeftWidth: "3px", borderLeftColor: formatTeamColour(driver.team_colour) }}
                                        className="flex items-center justify-between bg-[#161a23] border border-slate-800/60 rounded-xl px-3.5 py-2.5"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="font-f1 font-black italic text-sm text-slate-400 w-6">
                                                P{row.position}
                                            </span>
                                            <span className="font-f1 font-black italic uppercase text-sm text-white truncate">
                                                {driver.driver_name}
                                            </span>
                                        </div>
                                        <span className="text-[10px] font-f1 uppercase text-slate-500">
                                            {row.q_time || driver.team_id}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="flex justify-between pt-2">
                            <button
                                type="button"
                                onClick={() => goToSlide(1)}
                                className="text-xs font-f1 italic uppercase text-slate-400 hover:text-white"
                            >
                                ← Last 3 Races
                            </button>
                            <button
                                type="button"
                                onClick={() => goToSlide(3)}
                                className="text-xs font-f1 italic uppercase text-[#e10600] hover:text-white"
                            >
                                FP3 →
                            </button>
                        </div>
                    </section>

                    {/* SLIDE 4: FP3 UITSLAG (LOOP TERUG NAAR SLIDE 1) */}
                    <section className="w-full flex-shrink-0 snap-start px-4 md:px-6 pt-6 space-y-4">
                        <div className="bg-[#161a23] border border-slate-800 rounded-2xl p-5">
                            <p className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-[#e10600]">
                                Vrije Training
                            </p>
                            <h2 className="font-f1 text-xl font-black italic uppercase mt-1">
                                Uitslag FP3
                            </h2>
                            <p className="text-xs text-slate-400 mt-2">
                                Klaar voor koppeling met Supabase (bijv. tabel <code className="text-slate-200">session_results</code> met <code className="text-slate-200">session = &apos;FP3&apos;</code>).
                            </p>
                        </div>

                        <div className="space-y-2">
                            {fp3Order.map((row) => {
                                const driver = driverMap.get(row.driver_id);
                                if (!driver) return null;
                                return (
                                    <div
                                        key={`fp3-${row.driver_id}`}
                                        style={{ borderLeftWidth: "3px", borderLeftColor: formatTeamColour(driver.team_colour) }}
                                        className="flex items-center justify-between bg-[#161a23] border border-slate-800/60 rounded-xl px-3.5 py-2.5"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="font-f1 font-black italic text-sm text-slate-400 w-6">
                                                P{row.position}
                                            </span>
                                            <span className="font-f1 font-black italic uppercase text-sm text-white truncate">
                                                {driver.driver_name}
                                            </span>
                                        </div>
                                        <span className="text-[10px] font-f1 uppercase text-slate-500">
                                            {row.lap_time || "Nog geen tijd"}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="flex justify-between pt-2">
                            <button
                                type="button"
                                onClick={() => goToSlide(2)}
                                className="text-xs font-f1 italic uppercase text-slate-400 hover:text-white"
                            >
                                ← Quali Top 22
                            </button>
                            <button
                                type="button"
                                onClick={() => goToSlide(0)}
                                className="text-xs font-f1 font-black italic uppercase text-[#e10600] hover:text-white"
                            >
                                Terug naar Predict ↻
                            </button>
                        </div>
                    </section>
                </div>

                {/* Dots indicator onderin */}
                <div className="flex items-center justify-center gap-2 mt-6">
                    {SLIDES.map((slide, idx) => (
                        <button
                            key={slide.key}
                            type="button"
                            aria-label={slide.label}
                            onClick={() => goToSlide(idx)}
                            className={`h-2 rounded-full transition-all ${
                                activeSlide === idx ? "w-6 bg-[#e10600]" : "w-2 bg-slate-700"
                            }`}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}