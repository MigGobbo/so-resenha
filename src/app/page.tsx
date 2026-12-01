"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays, Check, ChevronRight, Clock3, Coffee, FileText,
  LayoutDashboard, LockKeyhole, LogOut, MapPin, Menu, Plus,
  Sparkles, WalletCards, GitBranch, Trash2, Pencil, X, Users
} from "lucide-react";
import { emptyAppState, parseAppState, type AgendaItem, type AppState, type PadBranch, type Resenha } from "@/lib/app-state";

const members = ["Gobbo", "Reis", "Bueno", "Benjamin", "Hingst", "Pastor", "Erick", "Borges", "Cris"];
type Section = "dashboard" | "agenda" | "resenhas" | "pad" | "salas";

const navItems: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Visão geral", icon: LayoutDashboard },
  { id: "agenda", label: "Agenda", icon: CalendarDays },
  { id: "resenhas", label: "Resenhas", icon: Coffee },
  { id: "pad", label: "ResenhaPad", icon: FileText },
  { id: "salas", label: "Salas livres", icon: MapPin },
];

export default function Home() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [password, setPassword] = useState("");
  const [member, setMember] = useState("");
  const [section, setSection] = useState<Section>("dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const [appState, setAppState] = useState<AppState>(emptyAppState);
  const [dataReady, setDataReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const [loginError, setLoginError] = useState("");
  const saveSequence = useRef(0);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const response = await fetch("/api/auth", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível verificar a sessão.");
        if (!active) return;
        if (result.authenticated) {
          setMember(localStorage.getItem("sr-member") || "");
          setAuthenticated(true);
          await loadSharedState();
        }
      } catch (error) {
        if (active) {
          setAuthenticated(false);
          setLoginError(error instanceof Error ? error.message : "Não foi possível iniciar.");
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    void restoreSession();
    return () => { active = false; };
  }, []);

  async function loadSharedState() {
    const response = await fetch("/api/state", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar os dados compartilhados.");

    const state = result.data ? parseAppState(result.data) : readLegacyState();
    if (!state) throw new Error("Os dados compartilhados têm um formato inválido.");
    setAppState(state);
    setDataReady(true);
  }

  async function login() {
    if (!password.trim()) return setLoginError("Digite a senha da resenha.");
    if (!member) return setLoginError("Escolha seu apelido.");
    setLoginError("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível entrar.");
      localStorage.setItem("sr-member", member);
      await loadSharedState();
      setAuthenticated(true);
    } catch (error) {
      await fetch("/api/auth", { method: "DELETE" });
      setLoginError(error instanceof Error ? error.message : "Não foi possível entrar.");
    }
  }

  async function logout() {
    try {
      const response = await fetch("/api/auth", { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      setAuthenticated(false);
      setDataReady(false);
      setPassword("");
    } catch (error) {
      setSaveStatus(error instanceof Error ? error.message : "Não foi possível sair.");
    }
  }

  useEffect(() => {
    if (!authenticated || !dataReady) return;
    const sequence = ++saveSequence.current;
    const timer = window.setTimeout(async () => {
      setSaveStatus("Salvando...");
      try {
        const response = await fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: appState }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível salvar.");
        if (sequence === saveSequence.current) setSaveStatus("Tudo salvo");
      } catch (error) {
        if (sequence === saveSequence.current) {
          setSaveStatus(error instanceof Error ? error.message : "Falha ao salvar os dados.");
        }
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [appState, authenticated, dataReady]);

  if (checkingSession) {
    return <main className="login-shell"><p className="login-subtitle">Conferindo sua sessão...</p></main>;
  }

  if (!authenticated) {
    return (
      <main className="login-shell">
        <div className="login-glow login-glow-one" />
        <div className="login-glow login-glow-two" />
        <motion.section initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="login-card">
          <Image src="/logo.png" alt="Só Resenha" width={150} height={150} className="login-logo" />
          <p className="eyebrow">Área da IA25</p>
          <h1>Bora resenhar?</h1>
          <p className="login-subtitle">Um cantinho privado só pra nossa galera.</p>
          <label><span>Quem é você?</span><select value={member} onChange={(event) => setMember(event.target.value)}><option value="">Selecione seu apelido</option>{members.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
          <label><span>Senha compartilhada</span><div className="password-field"><LockKeyhole size={18} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} onKeyDown={(event) => event.key === "Enter" && login()} placeholder="••••••••" /></div></label>
          {loginError && <p className="login-error">{loginError}</p>}
          <button className="primary-button" onClick={() => void login()}>Entrar na resenha <ChevronRight size={18} /></button>
        </motion.section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><Image src="/logo.png" alt="" width={44} height={44} /><strong>Só Resenha</strong></div>
        <nav>{navItems.map((item) => { const Icon = item.icon; return <button key={item.id} className={section === item.id ? "active" : ""} onClick={() => { setSection(item.id); setMenuOpen(false); }}><Icon size={19} /><span>{item.label}</span></button>; })}</nav>
        <div className="sidebar-profile"><div className="avatar">{member.slice(0, 1)}</div><div><strong>{member}</strong></div><button className="icon-button" onClick={() => void logout()} aria-label="Sair"><LogOut size={17} /></button></div>
      </aside>
      {menuOpen && <button className="sidebar-backdrop" aria-label="Fechar menu" onClick={() => setMenuOpen(false)} />}
      <section className="content">
        <header className="topbar"><button className="menu-button" aria-label="Abrir menu" onClick={() => setMenuOpen(true)}><Menu /></button><span className="save-status" role="status">{saveStatus}</span></header>
        <AnimatePresence mode="wait"><motion.div key={section} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.18 }} className="page">
          {section === "dashboard" && <Dashboard onNavigate={setSection} member={member} agendaItems={appState.agenda} resenhas={appState.resenhas} />}
          {section === "agenda" && <Agenda items={appState.agenda} onChange={(agenda) => setAppState((current) => ({ ...current, agenda }))} />}
          {section === "resenhas" && <Resenhas member={member} resenhas={appState.resenhas} onChange={(resenhas) => setAppState((current) => ({ ...current, resenhas }))} />}
          {section === "pad" && <Pad branches={appState.branches} onChange={(branches) => setAppState((current) => ({ ...current, branches }))} />}
          {section === "salas" && <Rooms />}
        </motion.div></AnimatePresence>
      </section>
    </main>
  );
}

function Dashboard({ onNavigate, member, agendaItems, resenhas }: { onNavigate: (section: Section) => void; member: string; agendaItems: AgendaItem[]; resenhas: Resenha[] }) {
  const sortedAgenda = [...agendaItems].filter((item) => !item.done).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  const pendingCount = agendaItems.filter((item) => !item.done).length;
  const nextResenha = [...resenhas].sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <>
      <div className="welcome"><div><p className="eyebrow">SEGUNDA-FEIRA, 30 DE NOVEMBRO</p><h1>E aí, {member}! <span>👋</span></h1></div><button className="primary-button compact" onClick={() => onNavigate("resenhas")}><Plus size={17} /> Nova resenha</button></div>
      <div className="stats-grid">
        <article className="stat-card purple"><span><CalendarDays /></span><div><strong>{pendingCount}</strong><p>Pra entregar</p></div></article>
        <article className="stat-card lime"><span><Coffee /></span><div><strong>{resenhas.length}</strong><p>Resenhas</p></div></article>
      </div>
      <div className="dashboard-grid">
        <section className="panel upcoming"><div className="panel-title"><div><p className="eyebrow">PRÓXIMO PRAZO</p><h2>Entregas da semana</h2></div><button onClick={() => onNavigate("agenda")}>Ver agenda <ChevronRight size={16} /></button></div>
          {sortedAgenda.length ? sortedAgenda.slice(0, 3).map((item, index) => {
            const date = new Date(`${item.date}T12:00:00`);
            return <Deadline key={`${item.title}-${item.date}`} date={String(date.getDate()).padStart(2, "0")} month={date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").toUpperCase()} title={item.title} meta={item.description || "Sem descrição"} type={index === 0 ? "urgente" : "normal"} />;
          }) : <p className="empty-agenda">Nada pra entregar. Milagre!</p>}
        </section>
        <section className="panel resenha-summary"><div className="panel-title"><div><p className="eyebrow">A PRÓXIMA</p><h2>{nextResenha?.title || "Nenhuma resenha ainda"}</h2></div><button onClick={() => onNavigate("resenhas")} aria-label="Ver resenhas"><ChevronRight /></button></div>{nextResenha ? <><div className="event-art"><Sparkles /><strong>Resenha</strong><span>{displayDate(nextResenha.date)}</span></div><div className="event-info"><p><Clock3 size={16} /> {nextResenha.time}</p><p><WalletCards size={16} /> R$ {nextResenha.price}</p></div><div className="attendance"><div className="mini-avatars">{nextResenha.confirmedBy.slice(0, 4).map((name) => <span key={name}>{name.slice(0, 1)}</span>)}</div><strong>{nextResenha.confirmedBy.length} confirmados</strong></div><div className="progress"><span style={{ width: `${Math.min(nextResenha.confirmedBy.length * 11, 100)}%` }} /></div></> : <p className="empty-agenda">Crie uma resenha para reunir a galera.</p>}</section>
      </div>
    </>
  );
}

function displayDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date || "A DEFINIR";
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).toUpperCase();
}

function readLegacyState(): AppState {
  function read(key: string): unknown {
    const saved = localStorage.getItem(key);
    if (!saved) return undefined;
    try {
      return JSON.parse(saved);
    } catch (error) {
      console.warn(`Não foi possível migrar o dado local "${key}":`, error);
      return undefined;
    }
  }

  const legacyAgenda = read("sr-agenda");
  const legacyResenhas = read("sr-resenhas");
  const legacyBranches = read("sr-pad-branches");
  const legacyPad = localStorage.getItem("sr-pad") || "";
  const state = parseAppState({
    agenda: Array.isArray(legacyAgenda) ? legacyAgenda : [],
    resenhas: Array.isArray(legacyResenhas) ? legacyResenhas : [],
    branches: Array.isArray(legacyBranches) && legacyBranches.length
      ? legacyBranches
      : [{ id: "main", name: "principal", content: legacyPad }],
  });
  if (!state) {
    console.warn("Os dados locais não puderam ser migrados e foram iniciados vazios.");
    return emptyAppState;
  }
  return state;
}

function Deadline({ date, month, title, meta, type }: { date: string; month: string; title: string; meta: string; type: "urgente" | "normal" }) {
  return <article className="deadline"><div className={`date-box ${type}`}><strong>{date}</strong><span>{month}</span></div><div className="deadline-copy"><strong>{title}</strong><p>{meta}</p></div><button aria-label="Abrir prazo"><ChevronRight size={18} /></button></article>;
}

function Agenda({ items, onChange }: { items: AgendaItem[]; onChange: (items: AgendaItem[]) => void }) {
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState({ title: "", date: "", description: "" });
  const [details, setDetails] = useState<{ title: string; date: string; done: boolean; description?: string } | null>(null);

  function startEdit(index: number) {
    setEditing(index);
    setDraft({ title: items[index].title, date: items[index].date, description: items[index].description || "" });
  }

  function saveEdit() {
    if (editing === null || !draft.title.trim()) return;
    onChange(items.map((item, index) => index === editing ? { ...item, title: draft.title.trim(), date: draft.date, description: draft.description.trim() } : item));
    setEditing(null);
  }

  function addItem() {
    onChange([...items, { title: "Nova atividade", date: new Date().toISOString().slice(0, 10), done: false, description: "" }]);
  }

  function deleteItem(index: number) {
    const item = items[index];
    if (!window.confirm(`Excluir a atividade "${item.title}"?`)) return;
    onChange(items.filter((_, itemIndex) => itemIndex !== index));
    if (editing === index) setEditing(null);
  }

  const sortedItems = [...items].sort((a, b) => (a.done === b.done ? (a.date || "9999").localeCompare(b.date || "9999") : a.done ? 1 : -1));

  return (
    <>
      <div className="welcome">
        <div><p className="eyebrow">NADA PRA ENTREGAR. MILAGRE!</p><h1>Agenda acadêmica</h1></div>
        <button className="primary-button compact" onClick={addItem}><Plus size={17} /> Novo prazo</button>
      </div>
      <section className="panel list-panel">
        {sortedItems.map((item) => {
          const index = items.indexOf(item);
          return (
          <article className={`deadline agenda-row ${item.done ? "done" : ""}`} key={`${item.title}-${index}`}>
            <button className="check-button" onClick={() => onChange(items.map((it, i) => i === index ? { ...it, done: !it.done } : it))}>{item.done && <Check size={15} />}</button>
            {editing === index ? (
              <div className="agenda-edit">
                <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} aria-label="Nome da atividade" />
                <input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} aria-label="Data da atividade" />
                <textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Descrição do que deve ser feito" aria-label="Descrição da atividade" />
                <button className="icon-button save" onClick={saveEdit} aria-label="Salvar"><Check size={16} /></button>
                <button className="icon-button" onClick={() => setEditing(null)} aria-label="Cancelar"><X size={16} /></button>
              </div>
            ) : (
              <button className="deadline-copy activity-details" onClick={() => setDetails(item)}><strong>{item.title}</strong><p>{item.date ? new Date(`${item.date}T12:00:00`).toLocaleDateString("pt-BR") : "Sem data"}{item.description ? ` • ${item.description}` : ""}</p></button>
            )}
            {editing !== index && (
              <div className="agenda-actions">
                <button className="edit-button" onClick={() => startEdit(index)} aria-label={`Editar ${item.title}`}><Pencil size={16} /></button>
                <button className="delete-button" onClick={() => deleteItem(index)} aria-label={`Excluir ${item.title}`}><Trash2 size={16} /></button>
              </div>
            )}
          </article>
          );
        })}
      </section>
      {details && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onMouseDown={(event) => event.target === event.currentTarget && setDetails(null)}>
          <section className="modal-card activity-modal">
            <div className="modal-title"><div><p className="eyebrow">ATIVIDADE ACADÊMICA</p><h2>{details.title}</h2></div><button className="icon-button" onClick={() => setDetails(null)} aria-label="Fechar"><X /></button></div>
            <p className="detail-date"><CalendarDays size={17} /> {details.date ? new Date(`${details.date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "Sem data"}</p>
            <p className="detail-description">{details.description || "Nenhuma descrição foi adicionada."}</p>
          </section>
        </div>
      )}
    </>
  );
}

function Resenhas({ member, resenhas, onChange }: { member: string; resenhas: Resenha[]; onChange: (resenhas: Resenha[]) => void }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", time: "", date: "", price: "" });

  function createResenha() {
    if (!form.title.trim()) return;
    const date = form.date;
    onChange([{ title: form.title.trim(), description: form.description.trim() || "Mais uma resenha pra conta.", time: form.time || "A definir", date, price: form.price || "0,00", confirmedBy: [] }, ...resenhas]);
    setForm({ title: "", description: "", time: "", date: "", price: "" });
    setModalOpen(false);
  }

  function toggleConfirmation(index: number) {
    onChange(resenhas.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      const confirmedBy = item.confirmedBy.includes(member)
        ? item.confirmedBy.filter((name) => name !== member)
        : [...item.confirmedBy, member];
      return {
        ...item,
        confirmedBy,
      };
    }));
  }

  return (
    <>
      <div className="welcome"><div><p className="eyebrow">PRÓXIMOS ROLEZES</p><h1>Resenhas</h1></div><button className="primary-button compact" onClick={() => setModalOpen(true)}><Plus size={17} /> Criar resenha</button></div>
      <div className="resenha-grid">
        {resenhas.map((resenha, index) => (
          <section className="panel feature-resenha" key={`${resenha.title}-${index}`}>
            <div className="event-art large"><Sparkles /><strong>{resenha.title}</strong><span>{displayDate(resenha.date)}</span></div>
            <div className="feature-body">
              <p className="eyebrow">RESENHA DA GALERA</p>
              <h2 className="resenha-title">{resenha.title}</h2>
              <p className="resenha-description">{resenha.description}</p>
              <div className="event-info resenha-meta"><p><Clock3 size={16} /> {resenha.time}</p><p><WalletCards size={16} /> R$ {resenha.price}</p></div>
              <details className="confirmed-list">
                <summary>
                  <span className="confirmed-summary-icon"><Users size={16} /></span>
                  <span className="confirmed-summary-copy"><strong>{resenha.confirmedBy.length} {resenha.confirmedBy.length === 1 ? "confirmado" : "confirmados"}</strong><small>Ver quem vai</small></span>
                  <span className="confirmed-summary-avatars">{resenha.confirmedBy.slice(0, 3).map((name) => <i key={name}>{name.slice(0, 1)}</i>)}</span>
                </summary>
                {resenha.confirmedBy.length > 0 ? (
                  <div className="confirmed-names">
                    {resenha.confirmedBy.map((name) => (
                      <div className="confirmed-person" key={name}>
                        <span className="confirmed-avatar">{name.slice(0, 1)}</span>
                        <strong>{name}</strong>
                        {name === member && <small>Você</small>}
                        <Check size={14} />
                      </div>
                    ))}
                  </div>
                ) : <p className="confirmed-empty">Ainda ninguém confirmou. Seja o primeiro!</p>}
              </details>
              <button className={resenha.confirmedBy.includes(member) ? "primary-button compact going" : "secondary-button"} onClick={() => toggleConfirmation(index)}>
                {resenha.confirmedBy.includes(member) ? <><Check size={16} /> Confirmado</> : "Confirmar presença"}
              </button>
            </div>
          </section>
        ))}
      </div>
      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <section className="modal-card">
            <div className="modal-title"><div><p className="eyebrow">NOVA RESENHA</p><h2>Chama a galera</h2></div><button className="icon-button" onClick={() => setModalOpen(false)} aria-label="Fechar"><X /></button></div>
            <label><span>Título</span><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Ex: Futebol no campinho" /></label>
            <label><span>Descrição</span><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="O que vai rolar?" /></label>
            <div className="form-grid"><label><span>Dia</span><input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label><label><span>Horário</span><input type="time" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} /></label></div>
            <label><span>Preço (opcional)</span><input type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="25,00" /></label>
            <button className="primary-button modal-submit" onClick={createResenha}><Plus size={17} /> Criar resenha</button>
          </section>
        </div>
      )}
    </>
  );
}

function Pad({ branches, onChange }: { branches: PadBranch[]; onChange: (branches: PadBranch[]) => void }) {
  const [activeId, setActiveId] = useState("main");
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [branchName, setBranchName] = useState("");
  const activeBranch = branches.find((branch) => branch.id === activeId) || branches[0];

  function updateBranch(value: string) {
    const updated = branches.map((branch) => branch.id === activeId ? { ...branch, content: value } : branch);
    onChange(updated);
  }

  function createBranch() {
    if (!branchName.trim()) return;
    const id = `${Date.now()}`;
    const updated = [...branches, { id, name: branchName.trim(), content: "" }];
    onChange(updated);
    setActiveId(id);
    setBranchName("");
    setBranchModalOpen(false);
  }

  function deleteBranch(id: string) {
    if (branches.length === 1 || id === "main") return;
    const updated = branches.filter((branch) => branch.id !== id);
    onChange(updated);
    setActiveId(updated[0].id);
  }

  return (
    <>
      <div className="welcome"><div><p className="eyebrow">SINCRONIZADO COM A TURMA</p><h1>ResenhaPad</h1></div><span className="saved-pill"><Check size={14} /> dados compartilhados</span></div>
      <div className="branch-bar">
        <div className="branch-list">{branches.map((branch) => <button key={branch.id} className={branch.id === activeId ? "active" : ""} onClick={() => setActiveId(branch.id)}><GitBranch size={15} /> {branch.name}{branch.id !== "main" && <span role="button" tabIndex={0} onClick={(event) => { event.stopPropagation(); deleteBranch(branch.id); }} onKeyDown={(event) => event.key === "Enter" && deleteBranch(branch.id)}><Trash2 size={13} /></span>}</button>)}</div>
        <button className="primary-button compact" onClick={() => setBranchModalOpen(true)}><Plus size={16} /> Nova branch</button>
      </div>
      <section className="pad-panel"><div className="pad-toolbar"><strong>{activeBranch.name}</strong><div><button>B</button><button>I</button><button>≡</button></div></div><textarea value={activeBranch.content} onChange={(event) => updateBranch(event.target.value)} placeholder={"Comece a escrever a resenha...\n\nSugestão: bora decidir o rolê?"} /></section>
      {branchModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <section className="modal-card branch-modal">
            <div className="modal-title"><div><p className="eyebrow">RESENHAPAD</p><h2>Nova branch</h2></div><button className="icon-button" onClick={() => setBranchModalOpen(false)} aria-label="Fechar"><X /></button></div>
            <label><span>Nome da branch</span><input autoFocus value={branchName} onChange={(event) => setBranchName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && createBranch()} placeholder="Ex: ideias-do-fim-de-semana" /></label>
            <button className="primary-button modal-submit" onClick={createBranch}><GitBranch size={17} /> Criar branch</button>
          </section>
        </div>
      )}
    </>
  );
}

function Rooms() {
  type RoomSchedule = {
    rooms: { id: string; block: string; number: string }[];
    days: { id: string; name: string }[];
    periods: { id: string; name: string; starttime: string; endtime: string }[];
    occupied: string[];
    source: string;
    validFrom: string | null;
  };
  const [schedule, setSchedule] = useState<RoomSchedule | null>(null);
  const [selectedDay, setSelectedDay] = useState("0");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/rooms", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível carregar a grade.");
        return result as RoomSchedule;
      })
      .then((result) => {
        if (!active) return;
        setSchedule(result);
        const today = new Date().getDay();
        setSelectedDay(String(today === 0 ? 0 : today - 1));
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Não foi possível carregar a grade do IFC.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const occupied = new Set(schedule?.occupied || []);
  const selectedDayName = schedule?.days.find((day) => day.id === selectedDay)?.name;

  return (
    <>
      <div className="welcome">
        <div><p className="eyebrow">GRADE OFICIAL DO IFC</p><h1>Salas livres</h1></div>
        <a className="saved-pill rooms-source" href="https://ifc-camboriu.edupage.org/timetable/" target="_blank" rel="noreferrer">Ver horário no EduPage <ChevronRight size={14} /></a>
      </div>
      <p className="rooms-note">Disponibilidade calculada a partir das aulas cadastradas para os blocos F e J. Consulte a escola para confirmar alterações de última hora.</p>
      {schedule?.validFrom && <p className="schedule-validity">Grade válida desde {new Date(`${schedule.validFrom}T12:00:00`).toLocaleDateString("pt-BR")}.</p>}
      {loading && <div className="rooms-state"><span className="loading-dot" /> Consultando o horário oficial...</div>}
      {error && <div className="rooms-state rooms-error"><p>{error}</p><button className="secondary-button" onClick={() => window.location.reload()}>Tentar novamente</button></div>}
      {schedule && (
        <>
          <div className="room-day-tabs" role="tablist" aria-label="Dia da semana">
            {schedule.days.map((day) => <button key={day.id} role="tab" aria-selected={selectedDay === day.id} className={selectedDay === day.id ? "active" : ""} onClick={() => setSelectedDay(day.id)}>{day.name}</button>)}
          </div>
          <div className="room-schedule-heading"><h2>{selectedDayName}</h2><span>Somente salas livres dos blocos F e J</span></div>
          <section className="room-period-list">
            {schedule.periods.map((period) => {
              const freeRooms = schedule.rooms.filter((room) => !occupied.has(`${selectedDay}:${period.id}:${room.id}`));
              return (
                <article className={`room-period ${freeRooms.length ? "" : "room-period-full"}`} key={period.id}>
                  <div className="period-time"><Clock3 size={16} /><strong>{period.starttime}–{period.endtime}</strong></div>
                  {freeRooms.length ? (
                    <div className="free-room-groups">
                      {["F", "J"].map((block) => {
                        const blockRooms = freeRooms.filter((room) => room.block === block);
                        return blockRooms.length ? <div className="free-room-group" key={block}><span>Bloco {block}</span><div>{blockRooms.map((room) => <i key={room.id}>{room.number}</i>)}</div></div> : null;
                      })}
                    </div>
                  ) : <p className="no-free-rooms">Nenhuma sala livre</p>}
                </article>
              );
            })}
          </section>
          <p className="schedule-footnote">Os intervalos entre aulas não aparecem como horários de aula. A lista é baseada na grade publicada e pode não refletir mudanças excepcionais.</p>
        </>
      )}
    </>
  );
}
