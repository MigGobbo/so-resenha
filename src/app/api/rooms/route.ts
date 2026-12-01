import { NextResponse } from "next/server";
import { hasValidSession } from "@/lib/session";

type TableRow = Record<string, unknown>;
type EduPageResponse = {
  r?: {
    regular?: {
      default_num?: string;
      timetables?: { tt_num?: string; datefrom?: string }[];
    };
    dbiAccessorRes?: {
      tables?: { id: string; data_rows?: TableRow[] }[];
    };
  };
};

const timetableUrl = "https://ifc-camboriu.edupage.org/timetable/server";

async function requestEduPage(fileName: string, functionName: string, args: unknown[]) {
  const response = await fetch(`${timetableUrl}/${fileName}.js?__func=${functionName}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ __args: args, __gsh: "00000000" }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`EduPage respondeu com status ${response.status}.`);
  }

  const payload = await response.json() as EduPageResponse;
  if (!payload.r) throw new Error("A resposta do EduPage não contém dados da grade.");
  return payload.r;
}

function rowsFor(tables: { id: string; data_rows?: TableRow[] }[], id: string) {
  return tables.find((table) => table.id === id)?.data_rows || [];
}

export async function GET() {
  if (!await hasValidSession()) {
    return NextResponse.json({ error: "Entre para consultar as salas livres." }, { status: 401 });
  }

  try {
    const timetableInfo = await requestEduPage("ttviewer", "getTTViewerData", [null, new Date().getFullYear()]);
    const regular = timetableInfo.regular;
    const timetableNumber = regular?.default_num;
    if (!timetableNumber) throw new Error("O EduPage não informou uma grade regular ativa.");

    const currentTimetable = regular.timetables?.find((item) => item.tt_num === timetableNumber);
    const timetableData = await requestEduPage("regulartt", "regularttGetData", [null, timetableNumber]);
    const tables = timetableData.dbiAccessorRes?.tables;
    if (!tables) throw new Error("A resposta do EduPage não contém os dados das salas.");

    const rooms = rowsFor(tables, "classrooms")
      .map((room) => {
        const match = String(room.name || "").match(/^SL\s*([FJ])\s*[- ]?\s*(\d+)/i);
        if (!match) return null;
        return { id: String(room.id), block: match[1].toUpperCase(), number: match[2] };
      })
      .filter((room): room is { id: string; block: string; number: string } => room !== null)
      .sort((a, b) => a.block.localeCompare(b.block) || Number(a.number) - Number(b.number));

    const days = rowsFor(tables, "days")
      .map((day) => ({ id: String(day.id), name: String(day.name || "") }))
      .sort((a, b) => Number(a.id) - Number(b.id));
    const periods = rowsFor(tables, "periods")
      .map((period) => ({
        id: String(period.period),
        name: String(period.name || ""),
        starttime: String(period.starttime || ""),
        endtime: String(period.endtime || ""),
      }))
      .sort((a, b) => Number(a.id) - Number(b.id));

    const roomIds = new Set(rooms.map((room) => room.id));
    const lessons = new Map(
      rowsFor(tables, "lessons").map((lesson) => [String(lesson.id), Number(lesson.durationperiods) || 1]),
    );
    const occupied = new Set<string>();

    for (const card of rowsFor(tables, "cards")) {
      const assignedRooms = Array.isArray(card.classroomids) ? card.classroomids.map(String) : [];
      const relevantRooms = assignedRooms.filter((roomId) => roomIds.has(roomId));
      if (!relevantRooms.length) continue;

      const startIndex = periods.findIndex((period) => period.id === String(card.period));
      if (startIndex < 0) continue;
      const duration = lessons.get(String(card.lessonid)) || 1;
      const dayBits = String(card.days || "");

      days.forEach((day, dayIndex) => {
        if (dayBits[dayIndex] !== "1") return;
        for (let offset = 0; offset < duration && startIndex + offset < periods.length; offset += 1) {
          relevantRooms.forEach((roomId) => {
            occupied.add(`${day.id}:${periods[startIndex + offset].id}:${roomId}`);
          });
        }
      });
    }

    return NextResponse.json({
      source: "https://ifc-camboriu.edupage.org/timetable/",
      validFrom: currentTimetable?.datefrom || null,
      rooms,
      days,
      periods,
      occupied: Array.from(occupied),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível consultar a grade do EduPage.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
