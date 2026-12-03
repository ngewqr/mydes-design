// Ornament storage. Uses Supabase when configured, otherwise this browser's localStorage.
import { CONFIG } from './config.js';

export class SlotTakenError extends Error {}

const uuid = () =>
  (crypto.randomUUID && crypto.randomUUID()) ||
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

class LocalStore {
  constructor() {
    this.key = 'mydes-tree-ornaments-v1';
    this.mode = 'local';
    this.channel = 'BroadcastChannel' in window ? new BroadcastChannel('mydes-tree') : null;
  }
  read() {
    try {
      return JSON.parse(localStorage.getItem(this.key) || '[]');
    } catch (e) {
      return [];
    }
  }
  async list() {
    return this.read().filter((r) => !r.hidden);
  }
  async uploadImage(blob) {
    return blobToDataUrl(blob);
  }
  async add(record) {
    const all = this.read();
    if (all.some((r) => r.slot === record.slot && !r.hidden)) throw new SlotTakenError();
    const row = { ...record, id: uuid(), created_at: new Date().toISOString(), hidden: false };
    all.push(row);
    try {
      localStorage.setItem(this.key, JSON.stringify(all));
    } catch (e) {
      throw new Error('This browser is out of storage for demo ornaments.');
    }
    if (this.channel) this.channel.postMessage(row);
    return row;
  }
  async report(id) {
    const all = this.read();
    const row = all.find((r) => r.id === id);
    if (row) {
      row.hidden = true;
      localStorage.setItem(this.key, JSON.stringify(all));
    }
  }
  subscribe(onInsert) {
    if (this.channel) this.channel.onmessage = (e) => onInsert(e.data);
  }
}

class SupabaseStore {
  constructor(client) {
    this.db = client;
    this.mode = 'supabase';
  }
  async list() {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db
        .from('ornaments')
        .select('id, created_at, slot, kind, spec, from_name, note, image_url')
        .order('created_at', { ascending: true })
        .range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows;
  }
  async uploadImage(blob, ext) {
    const path = `${uuid()}.${ext}`;
    const { error } = await this.db.storage
      .from(CONFIG.imageBucket)
      .upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
    if (error) throw error;
    return this.db.storage.from(CONFIG.imageBucket).getPublicUrl(path).data.publicUrl;
  }
  async add(record) {
    const id = uuid();
    const { error } = await this.db.from('ornaments').insert({ id, ...record });
    if (error) {
      if (error.code === '23505') throw new SlotTakenError();
      throw error;
    }
    return { ...record, id, created_at: new Date().toISOString() };
  }
  async report(id) {
    const { error } = await this.db.from('reports').insert({ ornament_id: id });
    if (error) throw error;
  }
  subscribe(onInsert) {
    this.db
      .channel('ornaments-feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ornaments' }, (p) => {
        if (!p.new.hidden) onInsert(p.new);
      })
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
