import { NextResponse } from "next/server";

export const revalidate = 3600; // 1 uur cachen

interface OpenF1Driver {
  driver_number: number;
  full_name: string;
  broadcast_name?: string;
  name_acronym?: string;
  team_name?: string;
  team_colour?: string | null;
  headshot_url?: string | null;
}

export async function GET() {
  try {
    const res = await fetch(
      "https://api.openf1.org/v1/drivers?session_key=latest",
      {
        next: { revalidate: 3600 },
      }
    );

    if (!res.ok) {
      return NextResponse.json([], { status: 200 });
    }

    const data: OpenF1Driver[] = await res.json();
    if (!Array.isArray(data)) {
      return NextResponse.json([], { status: 200 });
    }

    // Ontdubbel op driver_number en geef alleen de benodigde velden terug
    const unique = new Map<number, OpenF1Driver>();
    data.forEach((d) => {
      if (d.driver_number && !unique.has(d.driver_number)) {
        unique.set(d.driver_number, {
          driver_number: d.driver_number,
          full_name: d.full_name,
          broadcast_name: d.broadcast_name,
          name_acronym: d.name_acronym,
          team_name: d.team_name,
          team_colour: d.team_colour ?? null,
          headshot_url: d.headshot_url ?? null,
        });
      }
    });

    return NextResponse.json(Array.from(unique.values()), {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("Fout in /api/drivers-meta:", error);
    return NextResponse.json([], { status: 200 });
  }
}