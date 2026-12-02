/**
 * ==============================================================
 * IGGO KULINER — SUPABASE CLIENT CONFIGURATION
 * Isi SUPABASE_URL dan SUPABASE_ANON_KEY dari Dashboard Supabase
 * (Project Settings > API)
 * ==============================================================
 */

const SUPABASE_URL = "https://YOUR_PROJECT_ID.supabase.co";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

if (typeof supabase !== "undefined" && SUPABASE_URL !== "https://YOUR_PROJECT_ID.supabase.co") {
    window.supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
    window.supabaseClient = null;
    console.warn("Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_ANON_KEY di js/supabase-config.js");
}
