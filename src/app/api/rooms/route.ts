import { connect, type ClientHttp2Session, type IncomingHttpHeaders } from "node:http2";
import { NextResponse } from "next/server";
import { hasValidSession } from "@/lib/session";

type TableRow = Record<string, unknown>;
type EduPageTable = { id: string; data_rows?: TableRow[] };
type EduPageResponse = {
  reload?: boolean;
  r?: {
    regular?: {
      default_num?: string;
      timetables?: { tt_num?: string; datefrom?: string }[];
    };
    dbiAccessorRes?: {
      tables?: EduPageTable[];
    };
  };
};

type EduPageHttpResponse = {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
};

const timetableOrigin = "https://ifc-camboriu.edupage.org";
const timetableHost = "ifc-camboriu.edupage.org";
const timetableUserAgent = "SoResenha/1.0 (https://so-resenha.vercel.app/)";
const connectionTimeoutMs = 3_000;
const retryDelayMs = 250;

function waitForConnection(client: ClientHttp2Session) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      client.off("connect", onConnect);
      client.off("error", onError);
    };
    const onConnect = () => {
      cleanup();
      resolve();
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const timeout = setTimeout(() => {
      cleanup();
      client.destroy();
      const error = Object.assign(new Error("A conexão com o EduPage excedeu o tempo limite."), {
        code: "ETIMEDOUT",
      });
      reject(error);
    }, connectionTimeoutMs);

    client.once("connect", onConnect);
    client.once("error", onError);
  });
}

function isTemporaryNetworkError(error: unknown) {
  const temporaryCodes = new Set(["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "EAI_AGAIN"]);
  const visited = new Set<unknown>();
  let current: unknown = error;

  while (current instanceof Error && !visited.has(current)) {
    visited.add(current);
    if ("code" in current && typeof current.code === "string" && temporaryCodes.has(current.code)) return true;
    if (/ETIMEDOUT|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN/.test(current.message)) return true;
    current = "cause" in current ? current.cause : undefined;
  }

  return false;
}

function delay(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function requestHttp2(
  client: ClientHttp2Session,
  method: "GET" | "POST",
  path: string,
  headers: Record<string, string>,
  body?: string,
): Promise<EduPageHttpResponse> {
  return new Promise((resolve, reject) => {
    const request = client.request({
      ":method": method,
      ":scheme": "https",
      ":authority": timetableHost,
      ":path": path,
      ...headers,
    });
    const chunks: Buffer[] = [];
    let responseHeaders: IncomingHttpHeaders | undefined;

    request.on("response", (incomingHeaders) => {
      responseHeaders = incomingHeaders;
    });
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.once("error", reject);
    request.once("end", () => {
      if (!responseHeaders || typeof responseHeaders[":status"] !== "number") {
        reject(new Error("O EduPage não informou o status da resposta."));
        return;
      }

      resolve({
        status: responseHeaders[":status"],
        headers: responseHeaders,
        body: Buffer.concat(chunks).toString("utf8"),
      });
    });

    if (body === undefined) request.end();
    else request.end(body);
  });
}

function updateCookies(cookies: Map<string, string>, headers: IncomingHttpHeaders) {
  for (const setCookie of headers["set-cookie"] || []) {
    const pair = setCookie.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator <= 0) continue;

    const name = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim();
    if (value) cookies.set(name, value);
    else cookies.delete(name);
  }
}

async function requestEduPage(
  client: ClientHttp2Session,
  cookies: Map<string, string>,
  fileName: string,
  functionName: string,
  args: unknown[],
) {
  const body = JSON.stringify({ __args: args, __gsh: "00000000" });
  const response = await requestHttp2(
    client,
    "POST",
    `/timetable/server/${fileName}.js?__func=${functionName}`,
    {
      accept: "*/*",
      "content-type": "application/json; charset=UTF-8",
      "content-length": String(Buffer.byteLength(body)),
      origin: timetableOrigin,
      referer: `${timetableOrigin}/`,
      "user-agent": timetableUserAgent,
      ...(cookies.size ? { cookie: Array.from(cookies, ([name, value]) => `${name}=${value}`).join("; ") } : {}),
    },
    body,
  );

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`EduPage respondeu com status ${response.status}.`);
  }

  updateCookies(cookies, response.headers);

  let payload: EduPageResponse;
  try {
    payload = JSON.parse(response.body) as EduPageResponse;
  } catch {
    throw new Error("O EduPage retornou uma resposta inválida.");
  }

  if (payload.reload) throw new Error("O EduPage solicitou recarregar a sessão da grade.");
  if (!payload.r) throw new Error("A resposta do EduPage não contém dados da grade.");
  return payload.r;
}

async function loadTimetableAttempt() {
  const client = connect(timetableOrigin);
  try {
    await waitForConnection(client);

    const cookies = new Map<string, string>();
    const bootstrapResponse = await requestHttp2(client, "GET", "/timetable/", {
      accept: "text/html",
      "user-agent": timetableUserAgent,
    });
    if (bootstrapResponse.status < 200 || bootstrapResponse.status >= 300) {
      throw new Error(`EduPage respondeu com status ${bootstrapResponse.status} ao iniciar a sessão.`);
    }
    updateCookies(cookies, bootstrapResponse.headers);

    const timetableInfo = await requestEduPage(client, cookies, "ttviewer", "getTTViewerData", [
      null,
      new Date().getFullYear(),
    ]);
    const regular = timetableInfo.regular;
    const timetableNumber = regular?.default_num;
    if (!timetableNumber) throw new Error("O EduPage não informou uma grade regular ativa.");

    const currentTimetable = regular.timetables?.find((item) => item.tt_num === timetableNumber);
    const timetableData = await requestEduPage(client, cookies, "regulartt", "regularttGetData", [
      null,
      timetableNumber,
    ]);
    const tables = timetableData.dbiAccessorRes?.tables;
    if (!tables) throw new Error("A resposta do EduPage não contém os dados das salas.");

    return { validFrom: currentTimetable?.datefrom || null, tables };
  } finally {
    client.close();
  }
}

async function loadTimetable() {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await loadTimetableAttempt();
    } catch (error) {
      if (attempt === 1 || !isTemporaryNetworkError(error)) throw error;
      await delay(retryDelayMs);
    }
  }

  throw new Error("Não foi possível conectar ao EduPage.");
}

function rowsFor(tables: EduPageTable[], id: string) {
  return tables.find((table) => table.id === id)?.data_rows || [];
}

export async function GET() {
  if (!await hasValidSession()) {
    return NextResponse.json({ error: "Entre para consultar as salas livres." }, { status: 401 });
  }

  try {
    const { validFrom, tables } = await loadTimetable();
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
      source: `${timetableOrigin}/timetable/`,
      validFrom,
      rooms,
      days,
      periods,
      occupied: Array.from(occupied),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (isTemporaryNetworkError(error)) {
      console.error("Falha temporária ao conectar ao EduPage:", error);
      return NextResponse.json(
        { error: "O EduPage está temporariamente indisponível. Tente novamente em alguns instantes." },
        { status: 502 },
      );
    }

    const message = error instanceof Error ? error.message : "Não foi possível consultar a grade do EduPage.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
