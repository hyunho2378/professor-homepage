export class ApiError extends Error { constructor(msg, status, data) { super(msg); this.status = status; this.data = data; } }

async function request(method, url, body) {
  const opt = { method, credentials: 'same-origin', headers: {} };
  if (body instanceof FormData) opt.body = body;
  else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
  let res;
  try { res = await fetch(`/api${url}`, opt); }
  catch { throw new ApiError('인터넷 연결을 확인해 주세요. 잠시 뒤 다시 해 보시면 됩니다.', 0); }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) throw new ApiError(data?.error || (res.status >= 500 ? '서버가 잠시 깨어나는 중입니다. 10초 뒤 다시 해 주세요.' : '요청을 처리하지 못했습니다.'), res.status, data);
  return data;
}

export const api = {
  get: (u) => request('GET', u), post: (u, b) => request('POST', u, b ?? {}), put: (u, b) => request('PUT', u, b ?? {}), del: (u) => request('DELETE', u),
};
export const fileUrl = (id, w) => `/api/files/${encodeURIComponent(id)}${w ? `?w=${w}` : ''}`;
