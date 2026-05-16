/** Разбор потока логов Docker (multiplexed stdout/stderr для non-TTY). */

function dockerLogsBufferLooksMultiplexed(buf: Buffer): boolean {
  if (buf.length < 9) return false;
  const streamType = buf.readUInt8(0);
  if (streamType !== 1 && streamType !== 2) return false;
  const payloadSize = buf.readUInt32BE(4);
  return payloadSize >= 1 && payloadSize < 8_000_000 && 8 + payloadSize <= buf.length;
}

/** Без разбора строки в консоли браузера кажутся «пустыми» или с мусорными байтами в начале каждой строки. */
export function demuxDockerLogsBuffer(buf: Buffer): string {
  const stripNul = (s: string) => s.replace(/\0/g, "");
  if (!dockerLogsBufferLooksMultiplexed(buf)) {
    return stripNul(buf.toString("utf8"));
  }
  let out = "";
  let i = 0;
  while (i + 8 <= buf.length) {
    const payloadSize = buf.readUInt32BE(i + 4);
    if (payloadSize < 1 || i + 8 + payloadSize > buf.length) {
      break;
    }
    out += buf.subarray(i + 8, i + 8 + payloadSize).toString("utf8");
    i += 8 + payloadSize;
  }
  const demuxed = stripNul(out).trimEnd();
  if (demuxed.length > 0) return demuxed;
  return stripNul(buf.toString("utf8"));
}
