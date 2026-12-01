export type AgendaItem = {
  title: string;
  date: string;
  done: boolean;
  description: string;
};

export type Resenha = {
  title: string;
  description: string;
  time: string;
  date: string;
  price: string;
  confirmedBy: string[];
};

export type PadBranch = {
  id: string;
  name: string;
  content: string;
};

export type AppState = {
  agenda: AgendaItem[];
  resenhas: Resenha[];
  branches: PadBranch[];
};

export const emptyAppState: AppState = {
  agenda: [],
  resenhas: [],
  branches: [{ id: "main", name: "principal", content: "" }],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown, maximumLength: number): string | null {
  return typeof value === "string" && value.length <= maximumLength ? value : null;
}

export function parseAppState(value: unknown): AppState | null {
  if (!isRecord(value) || !Array.isArray(value.agenda) || !Array.isArray(value.resenhas) || !Array.isArray(value.branches)) {
    return null;
  }
  if (value.agenda.length > 300 || value.resenhas.length > 200 || value.branches.length > 100) {
    return null;
  }

  const agenda: AgendaItem[] = [];
  for (const item of value.agenda) {
    if (!isRecord(item)) return null;
    const title = readString(item.title, 200);
    const date = readString(item.date, 40);
    const description = readString(item.description ?? "", 4000);
    if (title === null || date === null || description === null || typeof item.done !== "boolean") return null;
    agenda.push({ title, date, done: item.done, description });
  }

  const resenhas: Resenha[] = [];
  for (const item of value.resenhas) {
    if (!isRecord(item) || (item.confirmedBy !== undefined && !Array.isArray(item.confirmedBy))) return null;
    const confirmations = item.confirmedBy ?? [];
    if (!Array.isArray(confirmations) || confirmations.length > 100) return null;
    const title = readString(item.title, 200);
    const description = readString(item.description, 4000);
    const time = readString(item.time, 40);
    const date = readString(item.date, 40);
    const price = readString(item.price, 40);
    if (title === null || description === null || time === null || date === null || price === null) return null;
    const confirmedBy: string[] = [];
    for (const name of confirmations) {
      const parsedName = readString(name, 80);
      if (parsedName === null) return null;
      confirmedBy.push(parsedName);
    }
    resenhas.push({ title, description, time, date, price, confirmedBy });
  }

  const branches: PadBranch[] = [];
  for (const branch of value.branches) {
    if (!isRecord(branch)) return null;
    const id = readString(branch.id, 100);
    const name = readString(branch.name, 100);
    const content = readString(branch.content, 100_000);
    if (id === null || name === null || content === null) return null;
    branches.push({ id, name, content });
  }

  return {
    agenda,
    resenhas,
    branches: branches.length ? branches : emptyAppState.branches,
  };
}
