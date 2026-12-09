// 큰 파일을 8MB 조각으로 서버에 보낸다. 조각이 실패하면 같은 조각을 세 번까지 다시 보낸다
export async function bigUpload(offeringId, file, { title = '', onProgress } = {}) {
  const start = await fetch(`/api/admin/offerings/${offeringId}/uploads`, {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: file.name, size: file.size, mime: file.type, title }),
  });
  const s = await start.json().catch(() => ({}));
  if (!start.ok) throw new Error(s.error || '올리기를 시작하지 못했습니다.');
  let offset = 0;
  while (offset < file.size) {
    const part = file.slice(offset, offset + s.chunk);
    let out = null; let err = null;
    for (let i = 0; i < 3 && !out; i++) {
      try {
        const r = await fetch(`/api/admin/uploads/${s.uploadId}?offset=${offset}`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream' }, body: part });
        const j = await r.json().catch(() => ({}));
        if (r.ok) out = j; else { err = new Error(j.error || '올리지 못했습니다.'); if (r.status === 410 || r.status === 409) break; }
      } catch { err = new Error('인터넷 연결을 확인해 주세요.'); }
      if (!out) await new Promise((ok) => setTimeout(ok, 1500));
    }
    if (!out) throw err || new Error('올리지 못했습니다.');
    offset += part.size;
    onProgress?.(Math.min(100, Math.round((offset / file.size) * 100)));
    if (out.done) return { fileId: out.fileId, name: out.name };
  }
  throw new Error('올리기를 마치지 못했습니다.');
}
