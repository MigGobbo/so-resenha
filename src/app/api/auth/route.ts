import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  hasValidSession,
  sessionCookieName,
  sessionMaxAge,
} from "@/lib/session";

function secureCookie() {
  return process.env.NODE_ENV === "production";
}

export async function GET() {
  try {
    return NextResponse.json({ authenticated: await hasValidSession() });
  } catch (error) {
    console.error("Falha ao verificar a sessão:", error);
    return NextResponse.json({ error: "Não foi possível verificar a sessão." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const expectedPassword = process.env.APP_SHARED_PASSWORD;
  if (!expectedPassword || !process.env.APP_SESSION_SECRET) {
    return NextResponse.json(
      { error: "A proteção por senha ainda não foi configurada no ambiente do servidor." },
      { status: 503 },
    );
  }

  let submittedPassword: unknown;
  try {
    const body: unknown = await request.json();
    submittedPassword = typeof body === "object" && body !== null && "password" in body
      ? body.password
      : undefined;
  } catch {
    return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
  }

  if (typeof submittedPassword !== "string" || submittedPassword.length > 256) {
    return NextResponse.json({ error: "Senha inválida." }, { status: 401 });
  }

  const submittedHash = createHash("sha256").update(submittedPassword).digest();
  const expectedHash = createHash("sha256").update(expectedPassword).digest();
  if (!timingSafeEqual(submittedHash, expectedHash)) {
    return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
  }

  try {
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(sessionCookieName, createSessionToken(), {
      httpOnly: true,
      secure: secureCookie(),
      sameSite: "strict",
      path: "/",
      maxAge: sessionMaxAge,
    });
    return response;
  } catch (error) {
    console.error("Falha ao criar a sessão:", error);
    return NextResponse.json({ error: "Não foi possível iniciar a sessão." }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(sessionCookieName, "", {
    httpOnly: true,
    secure: secureCookie(),
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
