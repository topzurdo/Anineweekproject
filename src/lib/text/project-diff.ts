import { diffLines, type Change } from "diff";

export type SerializedChange = Pick<Change, "value" | "added" | "removed">;

export interface ProjectFileDiff {
  path: string;
  status: "modified" | "added" | "removed";
  changes: SerializedChange[];
  truncated: boolean;
}

function trimStrings(a: string, b: string, maxEach: number): { left: string; right: string; truncated: boolean } {
  if (a.length <= maxEach && b.length <= maxEach) {
    return { left: a, right: b, truncated: false };
  }
  return {
    left: a.slice(0, maxEach),
    right: b.slice(0, maxEach),
    truncated: true,
  };
}

/** Построить построчные диффы по файлам сгенерированного проекта. */
export function diffBotProjectFiles(
  before: readonly { path: string; content: string }[],
  next: readonly { path: string; content: string }[],
  opts?: { maxCharsPerSide?: number; maxChangeParts?: number }
): ProjectFileDiff[] {
  const maxChars = opts?.maxCharsPerSide ?? 96_000;
  const maxParts = opts?.maxChangeParts ?? 2_400;

  const bm = new Map(before.map((f) => [f.path.replace(/\\/g, "/"), f.content]));
  const nm = new Map(next.map((f) => [f.path.replace(/\\/g, "/"), f.content]));

  const paths = new Set<string>([...bm.keys(), ...nm.keys()]);
  const sorted = [...paths].sort((x, y) => x.localeCompare(y));

  const out: ProjectFileDiff[] = [];
  for (const path of sorted) {
    const oldC = bm.get(path);
    const newC = nm.get(path);
    let status: ProjectFileDiff["status"];
    if (oldC === undefined && newC !== undefined) status = "added";
    else if (oldC !== undefined && newC === undefined) status = "removed";
    else status = "modified";

    const oldTrim = trimStrings(oldC ?? "", newC ?? "", maxChars);

    let changes = diffLines(oldTrim.left, oldTrim.right, { newlineIsToken: true });
    let truncated = oldTrim.truncated;
    if (changes.length > maxParts) {
      changes = changes.slice(0, maxParts);
      truncated = true;
    }

    /* Пустые диффы для неизменённых файлов не показываем */
    const meaningful = changes.some((c) => c.added || c.removed);
    if (!meaningful && status === "modified") continue;

    out.push({
      path,
      status,
      changes: changes.map(({ value, added, removed }) => ({ value, added, removed })),
      truncated,
    });
  }

  return out;
}
