// Cliente HTTP + tipos compartidos
export type AvatarKind = 'gato' | 'conejo' | 'oso' | 'rana' | 'panda' | 'zorro' | 'pollito' | 'koala';
export type Tone = 'rosa' | 'cielo' | 'menta' | 'mantequilla' | 'lila' | 'durazno';
export const AVATARS: AvatarKind[] = ['gato', 'conejo', 'oso', 'rana', 'panda', 'zorro', 'pollito', 'koala'];
export const TONES: Tone[] = ['rosa', 'cielo', 'menta', 'mantequilla', 'lila', 'durazno'];

export interface User { id: string; name: string; handle: string; avatar: AvatarKind; color: Tone; email?: string; goal_pages?: number; share_activity?: boolean }
export interface Activity { title: string; page: number; pages: number; at: number; in_room: boolean; now: boolean }
export interface Friend extends User { status: 'accepted' | 'in' | 'out'; pinned: boolean; since: number; activity: Activity | null }
export interface Book {
  id: string; owner_id: string; title: string; author: string; pages: number; has_cover: boolean; color: Tone;
  origin: 'upload' | 'copy' | 'gift'; from_user: string | null; created_at: number;
  lent_to?: User | null; loan_id?: string; due_at?: number; page?: number; finished?: boolean;
  from?: User | null; borrowed_from?: User | null; owner?: User; lent?: boolean;
}
export interface Member extends User { vote: "next" | "prev" | null; ready: number; present: boolean; reading: boolean; host: boolean }
export interface Room {
  id: string; code: string; name: string; host_id: string; status: 'lobby' | 'reading'; page: number;
  book: Book | null; members: Member[]; started_at: number | null; created_at: number; max: number;
  call: { book: Book; page: number; at: number } | null;
}
export interface SessionPerson extends User { pages: number; seconds: number; firsts: number; avg_ms: number | null }
export interface RoomSummary {
  id: string; room_id: string; room_name: string; book: { id: string; title: string }; started_at: number; ended_at: number; duration: number;
  reading_seconds: number; pages: number; start_page: number; end_page: number; total_pages: number; finished: boolean; avg_page_seconds: number;
  fastest: { page: number; seconds: number } | null; slowest: { page: number; seconds: number } | null;
  people: SessionPerson[]; speedster: string | null; first_most: string | null; auto: boolean;
}
export interface DayStat { day: string; solo_pages: number; room_pages: number; solo_secs: number; room_secs: number }
export interface Stats {
  streak: { current: number; best: number; todayDone: boolean; goal: number; todayPages: number };
  totals: { solo_pages: number; room_pages: number; solo_secs: number; room_secs: number; finished: number; reading: number; books: number };
  daily: DayStat[]; rooms: { id: string; name: string; pages: number; seconds: number; members: number }[];
  roomDaily: { day: string; pages: number }[]; achievements: { key: string; unlocked_at: number }[]; catalog: Record<string, string>;
  recent: RoomSummary[]; withFriends: { user: User; sessions: number; pages: number; seconds: number }[];
}
export interface InboxItem { id: string; kind: string; title: string; body: string; data: any; read: boolean; created_at: number }

export const API = ((import.meta as any).env?.VITE_API as string | undefined)?.replace(/\/$/, '') || '';
const TOKEN_KEY = 'el.token';
export const getToken = () => localStorage.getItem(TOKEN_KEY) || '';
export const setToken = (t: string | null) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export async function api<T = any>(path: string, opts: { method?: string; body?: any; raw?: BodyInit; headers?: Record<string, string> } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(API + path, { method: opts.method || (opts.body !== undefined || opts.raw ? 'POST' : 'GET'), headers, body: opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  } catch {
    throw new ApiError(0, 'Sin conexión con el servidor. Revisa tu internet 🌙');
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event('el:unauthorized'));
    throw new ApiError(res.status, data?.error || 'Algo salió mal, intenta de nuevo');
  }
  return data as T;
}

export const fileUrl = (bookId: string) => `${API}/api/books/${bookId}/file`;
export const coverUrl = (bookId: string) => `${API}/api/books/${bookId}/cover?token=${encodeURIComponent(getToken())}`;

export function uploadBook(file: File, meta: { title: string; author: string; pages: number; color: Tone }, onProgress: (p: number) => void): Promise<Book> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/api/books`);
    xhr.setRequestHeader('Authorization', `Bearer ${getToken()}`);
    xhr.setRequestHeader('X-Title', encodeURIComponent(meta.title));
    xhr.setRequestHeader('X-Author', encodeURIComponent(meta.author));
    xhr.setRequestHeader('X-Pages', String(meta.pages));
    xhr.setRequestHeader('X-Color', meta.color);
    xhr.setRequestHeader('Content-Type', 'application/pdf');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: any = null; try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data.book);
      else reject(new ApiError(xhr.status, data?.error || 'No pudimos subir el libro'));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Se cortó la conexión mientras subíamos el libro'));
    xhr.send(file);
  });
}
export async function uploadCover(bookId: string, blob: Blob) {
  await fetch(`${API}/api/books/${bookId}/cover`, { method: 'PUT', headers: { Authorization: `Bearer ${getToken()}`, 'Content-Type': 'image/jpeg' }, body: blob });
}
