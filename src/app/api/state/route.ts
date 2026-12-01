import { NextRequest, NextResponse } from "next/server";
import { parseAppState } from "@/lib/app-state";
import { hasValidSession } from "@/lib/session";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

async function requireSession() {
  if (await hasValidSession()) return null;
  return NextResponse.json({ error: "Entre novamente para acessar os dados." }, { status: 401 });
}

export async function GET() {
  const denied = await requireSession();
  if (denied) return denied;

  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("app_state")
      .select("data")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw error;

    if (!data) return NextResponse.json({ data: null });
    const state = parseAppState(data.data);
    if (!state) {
      console.error("O estado compartilhado no Supabase não possui um formato válido.");
      return NextResponse.json({ error: "Os dados salvos estão inválidos. Contate o administrador." }, { status: 500 });
    }
    return NextResponse.json({ data: state });
  } catch (error) {
    console.error("Falha ao carregar os dados compartilhados:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Não foi possível carregar o banco compartilhado." },
      { status: 503 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const denied = await requireSession();
  if (denied) return denied;

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 1_000_000) {
    return NextResponse.json({ error: "O conteúdo enviado é grande demais." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitação inválida." }, { status: 400 });
  }

  const input = typeof body === "object" && body !== null && "data" in body ? body.data : null;
  const state = parseAppState(input);
  if (!state || JSON.stringify(state).length > 1_000_000) {
    return NextResponse.json({ error: "Os dados enviados são inválidos ou excedem o limite permitido." }, { status: 400 });
  }

  try {
    const supabase = createSupabaseAdminClient();
    const { error } = await supabase
      .from("app_state")
      .upsert({ id: 1, data: state, updated_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) throw error;
    return NextResponse.json({ saved: true });
  } catch (error) {
    console.error("Falha ao salvar os dados compartilhados:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Não foi possível salvar no banco compartilhado." },
      { status: 503 },
    );
  }
}
