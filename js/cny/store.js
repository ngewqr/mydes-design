// Paper-cut storage. Uses Supabase when configured, otherwise this browser's localStorage
// (add ?demo to the address to try the page without touching the real window).
import { CONFIG } from '/js/config.js';

export class PaneTakenError extends Error {}

const uuid = () =>
  (crypto.randomUUID && crypto.randomUUID()) ||
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const COLUMNS = 'id, created_at, pane, spec, from_name, wish';

class LocalStore {
  constructor() {
    this.key = 'mydes-papercuts-v1';
    this.mode = 'local';
    this.channel = 'BroadcastChannel' in window ? new BroadcastChannel('mydes-papercuts') : null;
  }
  read() {
    try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; }
  }
  async list() { return this.read().filter((r) => !r.hidden); }
  async add(record) {
    const all = this.read();
    if (all.some((r) => r.pane === record.pane && !r.hidden)) throw new PaneTakenError();
    const row = { ...record, id: uuid(), created_at: new Date().toISOString(), hidden: false };
    all.push(row);
    try { localStorage.setItem(this.key, JSON.stringify(all)); } catch (e) { throw new Error('This browser is out of storage for demo paper-cuts.'); }
    if (this.channel) this.channel.postMessage(row);
    return row;
  }
  async report(id) {
    const all = this.read();
    const row = all.find((r) => r.id === id);
    if (row) { row.hidden = true; localStorage.setItem(this.key, JSON.stringify(all)); }
  }
  subscribe(onInsert) { if (this.channel) this.channel.onmessage = (e) => onInsert(e.data); }
}

class SupabaseStore {
  constructor(client) {
    this.db = client;
    this.mode = 'supabase';
  }
  async list() {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from('papercuts').select(COLUMNS)
        .order('created_at', { ascending: true }).range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows;
  }
  async add(record) {
    const id = uuid();
    const { error } = await this.db.from('papercuts').insert({ id, ...record });
    if (error) {
      if (error.code === '23505') throw new PaneTakenError();
      throw new Error(error.code === 'P0001' ? error.message : 'Could not paste it right now. Try again in a moment.');
    }
    return { ...record, id, created_at: new Date().toISOString() };
  }
  async report(id) {
    const { error } = await this.db.from('papercut_reports').insert({ papercut_id: id });
    if (error) throw error;
  }
  subscribe(onInsert) {
    this.db.channel('papercuts-feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'papercuts' }, (p) => { if (!p.new.hidden) onInsert(p.new); })
      .subscribe();
  }
}

export async function createStore() {
  const demo = new URLSearchParams(location.search).has('demo');
  if (!demo && CONFIG.supabaseUrl && CONFIG.supabaseAnonKey) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm');
    return new SupabaseStore(createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey));
  }
  return new LocalStore();
}
