import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://sjmxudhujluyytozcuq.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_W7aNdlPs6yz-qtdl3naTBw_Gq_zQRmQ';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;

export const supabaseUrl =
  (env?.VITE_SUPABASE_URL && env.VITE_SUPABASE_URL.trim()) || DEFAULT_SUPABASE_URL;

export const supabasePublishableKey =
  (env?.VITE_SUPABASE_PUBLISHABLE_KEY && env.VITE_SUPABASE_PUBLISHABLE_KEY.trim()) ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(supabaseUrl, supabasePublishableKey);
