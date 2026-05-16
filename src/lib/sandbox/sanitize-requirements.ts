/**
 * pip падает с «hash mismatch», если модель вставила --hash= из чужого lock-файла.
 * Убираем хеши и --require-hashes — оставляем обычные PEP 508 строки.
 */
export function sanitizeRequirementsTxtForPip(content: string): string {
  const noRequireHashes = content.replace(/^\s*--require-hashes\s*$/gim, "");
  const noHash = noRequireHashes.replace(/\s*\\?\s*--hash=\S+/g, "");
  return noHash
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, "").replace(/\\\s*$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
