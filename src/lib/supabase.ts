import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Strict URL validation to prevent throw 'Invalid URL' from createClient
export const isSupabaseConfigured =
  Boolean(rawUrl && rawKey && (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')));

/** 'local' = offline localStorage mode, 'cloud' = Supabase auth + database (cross-device sync). */
export const dataMode: 'local' | 'cloud' = isSupabaseConfigured ? 'cloud' : 'local';
export const isLocalMode = !isSupabaseConfigured;

const supabaseUrl = isSupabaseConfigured ? rawUrl : 'https://placeholder.supabase.co';
const supabaseAnonKey = isSupabaseConfigured ? rawKey : 'placeholder_key';

if (!isSupabaseConfigured) {
  console.warn(
    '[OmniWealth] Mode lokal aktif: data tersimpan di perangkat ini. ' +
    'Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di .env.local untuk login cloud & sinkron HP ↔ laptop.',
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
