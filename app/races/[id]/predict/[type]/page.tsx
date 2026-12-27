"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { DragDropContext, Droppable, Draggable, DropResult, DragStart } from "@hello-pangea/dnd";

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

interface CircuitHistoryRow {
    id: number | string;
    season: number;
    winner_name?: string | null;
    winner_team?: string | null;
    race_p2_name?: string | null;
    race_p3_name?: string | null;
    pole_name?: string | null;
    qualy_p2_name?: string | null;
    qualy_p3_name?: string | null;
    pole_time?: string | null;
    fastest_lap_driver?: string | null;
    fastest_lap_time?: string | null;
    race_youtube_url?: string | null;
    qualy_youtube_url?: string | null;
}

interface CircuitInfo {
    id: number;
    slug?: string | null;
    name?: string | null;
    city?: string | null;
    country?: string | null;
    track_length_km?: number | null;
    circuit_image_url?: string | null;
    lap_record_time?: string | null;
    lap_record_driver?: string | null;
    lap_record_year?: number | null;
    circuit_history?: CircuitHistoryRow[] | null;
}

interface RaceData {
    id: number;
    year?: number;
    round?: number;
    has_sprint?: boolean;
    sprint_race_start: string | null;
    qualifying_start: string | null;
    race_start: string | null;
    race_name?: string;
    circuit_id?: number | null;
    circuits?: CircuitInfo | CircuitInfo[] | null;
    [key: string]: any;
}

interface SessionResultRow {
    position: number;
    driver_id: string;
    time_text?: string | null;
}

type SessionType = "FP3" | "SPRINT_QUALY" | "SPRINT" | "QUALY";

type SlideKey =
    | "predict"
    | "sprint_qualy"
    | "sprint_result"
    | "fp3"
    | "qualy_result"
    | "history"
    | "weather_news";

interface SlideDef {
    key: SlideKey;
    label: string;
}

function buildSlides(typeParam: string | string[] | undefined, hasSprint: boolean): SlideDef[] {
    const mode = Array.isArray(typeParam) ? typeParam[0] : typeParam;

    if (mode === "sprint") {
        return [
            { key: "predict", label: "Predict" },
            { key: "sprint_qualy", label: "Sprint Qualy" },
            { key: "history", label: "Historie" },
            { key: "weather_news", label: "Nieuws & Weer" },
        ];
    }

    if (mode === "qualy") {
        if (hasSprint) {
            return [
                { key: "predict", label: "Predict" },
                { key: "sprint_result", label: "Sprint Uitslag" },
                { key: "sprint_qualy", label: "Sprint Qualy" },
                { key: "history", label: "Historie" },
                { key: "weather_news", label: "Nieuws & Weer" },
            ];
        }

        return [
            { key: "predict", label: "Predict" },
            { key: "fp3", label: "P3 Uitslag" },
            { key: "history", label: "Historie" },
            { key: "weather_news", label: "Nieuws & Weer" },
        ];
    }

    return [
        { key: "predict", label: "Predict" },
        { key: "qualy_result", label: "Quali Uitslag" },
        { key: "history", label: "Historie" },
        { key: "weather_news", label: "Nieuws & Weer" },
    ];
}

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

function getCircuitInfo(race: RaceData | null): CircuitInfo | null {
    if (!race?.circuits) return null;
    return Array.isArray(race.circuits) ? race.circuits[0] ?? null : race.circuits;
}

function getYouTubeEmbedUrl(url?: string | null): string | null {
    if (!url) return null;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
    return match ? `https://www.youtube.com/embed/${match[1]}` : null;
}

function getYouTubeWatchUrl(url?: string | null): string | null {
    if (!url) return null;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
    return match ? `https://www.youtube.com/watch?v=${match[1]}` : url;
}

function hasAnyHistoryData(row: CircuitHistoryRow): boolean {
    return Boolean(
        row.winner_name ||
            row.race_p2_name ||
            row.race_p3_name ||
            row.pole_name ||
            row.qualy_p2_name ||
            row.qualy_p3_name ||
            row.pole_time ||
            row.fastest_lap_driver ||
            row.fastest_lap_time ||
            row.race_youtube_url ||
            row.qualy_youtube_url
    );
}

function mapTableRows(
    rows: any[] | null | undefined,
    options?: { timeKeys?: string[]; arrayColumn?: string }
): SessionResultRow[] {
    if (!Array.isArray(rows) || rows.length === 0) return [];

    const arrayColumn = options?.arrayColumn;
    if (arrayColumn && Array.isArray(rows[0]?.[arrayColumn])) {
        const ids = rows[0][arrayColumn] as string[];
        return ids.map((driverId, idx) => ({
            position: idx + 1,
            driver_id: String(driverId),
            time_text: null,
        }));
    }

    const timeKeys = options?.timeKeys ?? ["time_text", "lap_time", "q_time"];

    return rows.map((row, idx) => {
        const matchedTimeKey = timeKeys.find((key) => row?.[key] != null && row[key] !== "");
        return {
            position: row.position ?? idx + 1,
            driver_id: String(row.driver_id),
            time_text: matchedTimeKey ? String(row[matchedTimeKey]) : null,
        };
    });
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
    const [isDraggingDriver, setIsDraggingDriver] = useState(false);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const touchStartRef = useRef<{ x: number; y: number } | null>(null);
    const swipeAxisRef = useRef<"undecided" | "x" | "y">("undecided");
    const [activeSlide, setActiveSlide] = useState<number>(0);
    const [dragOffsetX, setDragOffsetX] = useState<number>(0);
    const [isAnimatingSlide, setIsAnimatingSlide] = useState<boolean>(false);
    const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

    const [circuitHistory, setCircuitHistory] = useState<CircuitHistoryRow[]>([]);
    const [historyError, setHistoryError] = useState<string | null>(null);
    const [openHistoryVideos, setOpenHistoryVideos] = useState<Record<string, "race" | "qualy" | null>>({});
    const [sessionResults, setSessionResults] = useState<Record<SessionType, SessionResultRow[]>>({
        FP3: [],
        SPRINT_QUALY: [],
        SPRINT: [],
        QUALY: [],
    });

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

    const slides = useMemo(
        () => buildSlides(type, Boolean(race?.has_sprint)),
        [type, race?.has_sprint]
    );

    const circuitInfo = useMemo(() => getCircuitInfo(race), [race]);
    const circuitTitle = circuitInfo?.name || circuitInfo?.city || race?.race_name || "";

    useEffect(() => {
        setActiveSlide(0);
        setDragOffsetX(0);
    }, [type, raceId, race?.has_sprint]);

    const driverMap = useMemo(() => {
        const map = new Map<string, Driver>();
        drivers.forEach((d) => map.set(d.driver_id, d));
        return map;
    }, [drivers]);

    const prevIndex = (activeSlide - 1 + slides.length) % slides.length;
    const nextIndex = (activeSlide + 1) % slides.length;

    const commitSlideChange = (direction: -1 | 1) => {
        const width = stageRef.current?.clientWidth || 360;
        setIsAnimatingSlide(true);
        setDragOffsetX(-direction * width);

        window.setTimeout(() => {
            setIsAnimatingSlide(false);
            setDragOffsetX(0);
            setActiveSlide((prev) => (prev + direction + slides.length) % slides.length);
        }, 220);
    };

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
        if (isAnimatingSlide || isDraggingDriver) return;
        const touch = e.touches[0];
        touchStartRef.current = { x: touch.clientX, y: touch.clientY };
        swipeAxisRef.current = "undecided";
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
        if (!touchStartRef.current || isAnimatingSlide || isDraggingDriver) return;
        const touch = e.touches[0];
        const dx = touch.clientX - touchStartRef.current.x;
        const dy = touch.clientY - touchStartRef.current.y;

        if (swipeAxisRef.current === "undecided") {
            if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
            swipeAxisRef.current = Math.abs(dx) > Math.abs(dy) * 1.35 ? "x" : "y";
        }

        if (swipeAxisRef.current === "x") {
            setDragOffsetX(dx);
        }
    };

    const handleTouchEnd = () => {
        if (!touchStartRef.current || isDraggingDriver) return;
        const currentOffset = dragOffsetX;
        const width = stageRef.current?.clientWidth || 360;
        const threshold = Math.min(75, width * 0.2);

        touchStartRef.current = null;
        swipeAxisRef.current = "undecided";

        if (currentOffset <= -threshold) {
            commitSlideChange(1);
        } else if (currentOffset >= threshold) {
            commitSlideChange(-1);
        } else {
            setIsAnimatingSlide(true);
            setDragOffsetX(0);
            window.setTimeout(() => setIsAnimatingSlide(false), 180);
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
            setHistoryError(null);

            const { data: raceData, error: raceError } = await supabase
                .from("races")
                .select(`
                    id,
                    year,
                    round,
                    race_name,
                    has_sprint,
                    circuit_id,
                    fp1_start,
                    fp2_start,
                    fp3_start,
                    qualifying_start,
                    sprint_race_start,
                    race_start,
                    status,
                    circuits (
                        id,
                        slug,
                        name,
                        city,
                        country,
                        track_length_km,
                        circuit_image_url,
                        lap_record_time,
                        lap_record_driver,
                        lap_record_year,
                        circuit_history (
                            id,
                            season,
                            winner_name,
                            winner_team,
                            race_p2_name,
                            race_p3_name,
                            pole_name,
                            qualy_p2_name,
                            qualy_p3_name,
                            pole_time,
                            fastest_lap_driver,
                            fastest_lap_time,
                            race_youtube_url,
                            qualy_youtube_url
                        )
                    )
                `)
                .eq("id", raceId)
                .single();

            if (raceData && isMounted) {
                const typedRace = raceData as RaceData;
                setRace(typedRace);

                const joinedCircuit = getCircuitInfo(typedRace);
                const historyRows = Array.isArray(joinedCircuit?.circuit_history)
                    ? [...joinedCircuit.circuit_history].sort((a, b) => b.season - a.season)
                    : [];
                setCircuitHistory(historyRows);

                if (typedRace[config.timeField]) {
                    const deadline = new Date(typedRace[config.timeField]);
                    if (new Date() > deadline) {
                        setIsPastDeadline(true);
                    }
                }
            } else if (raceError && isMounted) {
                setCircuitHistory([]);
                setHistoryError(raceError.message);
            }

            const [driversRes, openF1Res, fp3Res, sprintQualyRes, sprintRes, qualyRes] = await Promise.all([
                supabase
                    .from("drivers")
                    .select("driver_id, driver_name, team_id, Order")
                    .eq("active", true)
                    .order("Order", { ascending: true }),
                fetch("/api/drivers-meta")
                    .then((res) => (res.ok ? res.json() : []))
                    .catch(() => [] as OpenF1Driver[]),
                supabase
                    .from("results_fp3")
                    .select("*")
                    .eq("race_id", raceId)
                    .order("position", { ascending: true }),
                supabase
                    .from("results_sprint_qualifying")
                    .select("*")
                    .eq("race_id", raceId)
                    .order("position", { ascending: true }),
                supabase
                    .from("results_sprint")
                    .select("*")
                    .eq("race_id", raceId)
                    .order("position", { ascending: true }),
                supabase
                    .from("results_qualifying")
                    .select("*")
                    .eq("race_id", raceId)
                    .order("position", { ascending: true }),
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

            const grouped: Record<SessionType, SessionResultRow[]> = {
                FP3: fp3Res.error ? [] : mapTableRows(fp3Res.data, { timeKeys: ["lap_time", "time_text"] }),
                SPRINT_QUALY: sprintQualyRes.error
                    ? []
                    : mapTableRows(sprintQualyRes.data, { timeKeys: ["q_time", "time_text"] }),
                SPRINT: sprintRes.error ? [] : mapTableRows(sprintRes.data, { timeKeys: ["time_text", "gap"] }),
                QUALY: qualyRes.error
                    ? []
                    : mapTableRows(qualyRes.data, {
                          timeKeys: ["q_time", "time_text"],
                          arrayColumn: "top_22_drivers",
                      }),
            };

            if (isMounted) {
                setSessionResults(grouped);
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

    const onDragStart = (_start: DragStart) => {
        if (isPastDeadline) return;
        setIsDraggingDriver(true);
    };

    const onDragEnd = (result: DropResult) => {
        setIsDraggingDriver(false);
        if (!result.destination || isPastDeadline) return;
        const items = Array.from(drivers);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);
        setDrivers(items);
    };

    const handleCopyOrderToPrediction = (rows: SessionResultRow[], sourceLabel: string) => {
        if (isPastDeadline || rows.length === 0) return;

        const orderedIds = rows.map((row) => row.driver_id);
        const reordered = [...drivers].sort((a, b) => {
            const indexA = orderedIds.indexOf(a.driver_id);
            const indexB = orderedIds.indexOf(b.driver_id);
            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
            if (indexA !== -1) return -1;
            if (indexB !== -1) return 1;
            return 0;
        });

        setDrivers(reordered);
        setCopyFeedback(`${sourceLabel} gekopieerd naar Predict`);
        setActiveSlide(0);
        setDragOffsetX(0);
        window.setTimeout(() => setCopyFeedback(null), 2500);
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

    const renderSessionResultsSlide = (
        sessionType: SessionType,
        eyebrow: string,
        title: string,
        emptyHint: string
    ) => {
        const rows = sessionResults[sessionType];

        return (
            <div className="px-4 md:px-6 pt-6 space-y-4">
                <div className="bg-[#161a23] border border-slate-800 rounded-2xl p-5 flex items-center justify-between gap-3">
                    <div>
                        <p className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-[#e10600]">
                            {eyebrow}
                        </p>
                        <h2 className="font-f1 text-xl font-black italic uppercase mt-1">
                            {title}
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={() => handleCopyOrderToPrediction(rows, title)}
                        disabled={isPastDeadline || rows.length === 0}
                        className="bg-[#e10600] hover:bg-white hover:text-[#e10600] disabled:opacity-40 text-white font-f1 font-black italic uppercase px-4 py-2.5 rounded-xl text-[10px] tracking-wider transition-colors shrink-0"
                    >
                        Kopieer naar Predict
                    </button>
                </div>

                {rows.length === 0 ? (
                    <div className="bg-[#161a23]/80 border border-slate-800/70 rounded-xl p-5 text-center">
                        <p className="font-f1 font-black italic uppercase text-sm text-slate-300">
                            Nog geen uitslag beschikbaar
                        </p>
                        <p className="text-xs text-slate-500 mt-1">{emptyHint}</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {rows.map((row) => {
                            const driver = driverMap.get(row.driver_id);
                            if (!driver) return null;
                            return (
                                <div
                                    key={`${sessionType}-${row.driver_id}`}
                                    style={{ borderLeftWidth: "3px", borderLeftColor: formatTeamColour(driver.team_colour) }}
                                    className="flex items-center justify-between bg-[#161a23] border border-slate-800/60 rounded-xl px-3.5 py-2.5"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="font-f1 font-black italic text-sm text-slate-400 w-7">
                                            P{row.position}
                                        </span>
                                        <span className="font-f1 font-black italic uppercase text-sm text-white truncate">
                                            {driver.driver_name}
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-f1 uppercase text-slate-500 shrink-0 ml-2">
                                        {row.time_text || driver.team_id}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    };

    const renderSlideContent = (slideIndex: number) => {
        const key = slides[slideIndex]?.key;

        if (key === "predict") {
            return (
                <div className="px-4 md:px-6 pt-6">
                    <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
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
                                                            className={`relative flex items-center gap-3 p-3 rounded-xl border ${
                                                                snapshot.isDragging
                                                                    ? "bg-[#1c222d] border-[#e10600] shadow-2xl text-white z-50 transition-none"
                                                                    : isInPointsZone
                                                                        ? "bg-[#161a23] border-slate-700/50 shadow-lg transition-colors"
                                                                        : "bg-[#161a23] border-slate-800/40 transition-colors"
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
                </div>
            );
        }

        if (key === "sprint_qualy") {
            return renderSessionResultsSlide(
                "SPRINT_QUALY",
                "Sprint Grid",
                "Sprint Qualy",
                "Vul results_sprint_qualifying voor deze race."
            );
        }

        if (key === "sprint_result") {
            return renderSessionResultsSlide(
                "SPRINT",
                "Sprint Uitslag",
                "Uitslag Sprintrace",
                "Vul results_sprint voor deze race."
            );
        }

        if (key === "fp3") {
            return renderSessionResultsSlide(
                "FP3",
                "Vrije Training",
                "Uitslag P3",
                "Vul results_fp3 voor deze race."
            );
        }

        if (key === "qualy_result") {
            return renderSessionResultsSlide(
                "QUALY",
                "Grid Referentie",
                "Qualifying Top 22",
                "Vul results_qualifying voor deze race."
            );
        }

        if (key === "history") {
            return (
                <div className="px-4 md:px-6 pt-6 space-y-4">
                    {historyError ? (
                        <div className="bg-[#161a23] border border-[#e10600]/40 rounded-2xl p-6 text-center space-y-1">
                            <p className="font-f1 font-black italic uppercase text-sm text-[#e10600]">
                                Historie kon niet geladen worden
                            </p>
                            <p className="text-xs text-slate-400">{historyError}</p>
                        </div>
                    ) : circuitHistory.length === 0 ? (
                        <div className="bg-[#161a23]/80 border border-slate-800/70 rounded-2xl p-6 text-center space-y-1">
                            <p className="font-f1 font-black italic uppercase text-sm text-slate-200">
                                Historiedata nog niet beschikbaar in de database
                            </p>
                            <p className="text-xs text-slate-500">
                                Er zijn nog geen `circuit_history`-records gekoppeld aan {circuitTitle || "dit circuit"}.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {circuitHistory.map((row) => {
                                const rowKey = String(row.id);
                                const raceVideoEmbed = getYouTubeEmbedUrl(row.race_youtube_url);
                                const qualyVideoEmbed = getYouTubeEmbedUrl(row.qualy_youtube_url);
                                const activeVideoType = openHistoryVideos[rowKey] ?? null;
                                const activeVideoEmbed =
                                    activeVideoType === "race"
                                        ? raceVideoEmbed
                                        : activeVideoType === "qualy"
                                            ? qualyVideoEmbed
                                            : null;
                                const activeVideoWatchUrl =
                                    activeVideoType === "race"
                                        ? getYouTubeWatchUrl(row.race_youtube_url)
                                        : activeVideoType === "qualy"
                                            ? getYouTubeWatchUrl(row.qualy_youtube_url)
                                            : null;
                                const hasData = hasAnyHistoryData(row);

                                return (
                                    <div
                                        key={row.id}
                                        className="relative rounded-2xl bg-[#12151d] border border-white/10 overflow-hidden shadow-xl"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="absolute inset-y-0 left-0 w-1.5 bg-[#e10600]"
                                        />

                                        <div className="pl-5 pr-4 py-4 md:pl-6 md:pr-6 md:py-5 space-y-4">
                                            <div className="text-center">
                                                <h2 className="font-f1 text-2xl md:text-3xl font-black italic tracking-tight text-white">
                                                    {row.season}
                                                </h2>
                                            </div>

                                            {!hasData ? (
                                                <div className="rounded-xl bg-[#0e1117]/80 border border-white/5 px-4 py-5 text-center">
                                                    <p className="font-f1 font-black italic uppercase text-xs text-slate-300">
                                                        Gegevens voor {row.season} nog niet beschikbaar in de database
                                                    </p>
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div className="flex flex-col justify-between space-y-3">
                                                        <div className="rounded-xl bg-[#0e1117]/85 border border-white/5 px-3.5 py-3 space-y-2 min-w-0">
                                                            <p className="font-f1 text-[11px] font-black italic uppercase tracking-wider text-white">
                                                                RACE
                                                            </p>

                                                            <div className="space-y-1.5 text-xs">
                                                                <div className="flex items-center justify-between gap-2 min-w-0">
                                                                    <span className="font-f1 font-black italic text-white shrink-0">
                                                                        P1
                                                                    </span>
                                                                    <span className="font-f1 font-bold uppercase text-slate-300 truncate text-right">
                                                                        {row.winner_name || "Nog niet ingevuld"}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2 min-w-0">
                                                                    <span className="font-f1 font-black italic text-white shrink-0">
                                                                        P2
                                                                    </span>
                                                                    <span className="font-f1 font-bold uppercase text-slate-300 truncate text-right">
                                                                        {row.race_p2_name || "Nog niet ingevuld"}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2 min-w-0">
                                                                    <span className="font-f1 font-black italic text-white shrink-0">
                                                                        P3
                                                                    </span>
                                                                    <span className="font-f1 font-bold uppercase text-slate-300 truncate text-right">
                                                                        {row.race_p3_name || "Nog niet ingevuld"}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {raceVideoEmbed && (
                                                            <div className="flex justify-center">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setOpenHistoryVideos((prev) => ({
                                                                            ...prev,
                                                                            [rowKey]: prev[rowKey] === "race" ? null : "race",
                                                                        }))
                                                                    }
                                                                    aria-expanded={activeVideoType === "race"}
                                                                    className="bg-[#e10600] hover:bg-white hover:text-[#e10600] text-white font-f1 font-black italic uppercase px-4 py-2 rounded-xl text-[11px] tracking-wider transition-colors"
                                                                >
                                                                    {activeVideoType === "race" ? "SLUIT VIDEO" : "VIDEO"}
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-col justify-between space-y-3">
                                                        <div className="rounded-xl bg-[#0e1117]/85 border border-white/5 px-3.5 py-3 space-y-2 min-w-0">
                                                            <p className="font-f1 text-[11px] font-black italic uppercase tracking-wider text-white truncate">
                                                                KWALIFICATIE
                                                            </p>

                                                            <div className="space-y-1.5 text-xs">
                                                                <div className="flex items-center justify-between gap-2 min-w-0">
                                                                    <span className="font-f1 font-black italic text-white shrink-0">
                                                                        P1
                                                                    </span>
                                                                    <span className="font-f1 font-bold uppercase text-slate-300 truncate text-right">
                                                                        {row.pole_name || "Nog niet ingevuld"}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2 min-w-0">
                                                                    <span className="font-f1 font-black italic text-white shrink-0">
                                                                        P2
                                                                    </span>
                                                                    <span className="font-f1 font-bold uppercase text-slate-300 truncate text-right">
                                                                        {row.qualy_p2_name || "Nog niet ingevuld"}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2 min-w-0">
                                                                    <span className="font-f1 font-black italic text-white shrink-0">
                                                                        P3
                                                                    </span>
                                                                    <span className="font-f1 font-bold uppercase text-slate-300 truncate text-right">
                                                                        {row.qualy_p3_name || "Nog niet ingevuld"}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {qualyVideoEmbed && (
                                                            <div className="flex justify-center">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setOpenHistoryVideos((prev) => ({
                                                                            ...prev,
                                                                            [rowKey]: prev[rowKey] === "qualy" ? null : "qualy",
                                                                        }))
                                                                    }
                                                                    aria-expanded={activeVideoType === "qualy"}
                                                                    className="bg-[#e10600] hover:bg-white hover:text-[#e10600] text-white font-f1 font-black italic uppercase px-4 py-2 rounded-xl text-[11px] tracking-wider transition-colors"
                                                                >
                                                                    {activeVideoType === "qualy" ? "SLUIT VIDEO" : "KWALI VIDEO"}
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {activeVideoType && activeVideoEmbed && (
                                                <div className="space-y-2">
                                                    <div className="aspect-video w-full rounded-xl overflow-hidden border border-white/10 bg-black">
                                                        <iframe
                                                            src={activeVideoEmbed}
                                                            title={`${circuitTitle || "Race"} ${row.season} ${
                                                                activeVideoType === "qualy" ? "kwalificatie" : "race"
                                                            } video`}
                                                            className="w-full h-full"
                                                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                                                            allowFullScreen
                                                        />
                                                    </div>
                                                    {activeVideoWatchUrl && (
                                                        <div className="flex justify-end">
                                                            <a
                                                                href={activeVideoWatchUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-xs font-f1 font-bold uppercase text-slate-300 hover:text-white underline"
                                                            >
                                                                Bekijken op YouTube
                                                            </a>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            );
        }

        return (
            <div className="px-4 md:px-6 pt-6">
                <div className="bg-[#161a23] border border-slate-800 rounded-2xl p-5 space-y-2">
                    <p className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-[#e10600]">
                        Nieuws & Weer
                    </p>
                    <h2 className="font-f1 text-xl font-black italic uppercase">
                        {circuitTitle}
                    </h2>
                    <p className="text-xs text-slate-400">
                        Weer- en nieuwsintegratie volgt binnenkort.
                    </p>
                </div>
            </div>
        );
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#0f111a] flex items-center justify-center font-f1 italic text-[#e10600]">
                GRID LADEN...
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0f111a] text-white pb-32">
            <header className="sticky top-0 z-40 bg-[#0f111a]/95 backdrop-blur-md border-b border-slate-800/80 px-4 md:px-6 py-4">
                <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[10px] font-f1 font-black italic uppercase tracking-widest text-[#e10600] truncate">
                            {circuitTitle || race?.race_name}
                        </p>
                        <h1 className="font-f1 text-xl md:text-2xl font-black italic uppercase truncate">
                            {config.title}
                        </h1>
                    </div>

                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving || isPastDeadline}
                        className="bg-[#e10600] hover:bg-white hover:text-[#e10600] disabled:opacity-40 text-white font-f1 font-black italic uppercase px-4 py-2 rounded-xl text-xs tracking-wider transition-colors shrink-0"
                    >
                        {saving ? "Opslaan..." : isPastDeadline ? "Gesloten" : "Opslaan"}
                    </button>
                </div>

                <div className="max-w-3xl mx-auto flex gap-2 mt-3 overflow-x-auto pb-1">
                    {slides.map((s, idx) => (
                        <button
                            key={s.key}
                            type="button"
                            onClick={() => {
                                setIsAnimatingSlide(false);
                                setDragOffsetX(0);
                                setActiveSlide(idx);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-f1 font-black italic uppercase tracking-wider shrink-0 transition-colors ${
                                idx === activeSlide
                                    ? "bg-white text-[#0f111a]"
                                    : "bg-[#161a23] text-slate-400 border border-slate-800"
                            }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>

                {copyFeedback && (
                    <div className="max-w-3xl mx-auto mt-2 text-[11px] text-green-400 font-f1 italic">
                        {copyFeedback}
                    </div>
                )}
            </header>

            <main className="max-w-3xl mx-auto">
                <div
                    ref={stageRef}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    className={isDraggingDriver ? "overflow-visible" : "overflow-hidden"}
                >
                    <div
                        style={
                            isDraggingDriver
                                ? { transform: "none", transition: "none" }
                                : {
                                      transform: `translate3d(calc(-100% + ${dragOffsetX}px), 0, 0)`,
                                      transition: isAnimatingSlide ? "transform 220ms ease-out" : "none",
                                  }
                        }
                        className="flex w-full"
                    >
                        <div className={isDraggingDriver ? "hidden" : "w-full shrink-0"}>
                            {renderSlideContent(prevIndex)}
                        </div>
                        <div className="w-full shrink-0">{renderSlideContent(activeSlide)}</div>
                        <div className={isDraggingDriver ? "hidden" : "w-full shrink-0"}>
                            {renderSlideContent(nextIndex)}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}