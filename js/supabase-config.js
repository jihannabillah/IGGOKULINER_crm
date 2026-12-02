/**
 * ==============================================================
 * IGGO KULINER — SUPABASE CLIENT CONFIGURATION
 * Isi SUPABASE_URL dan SUPABASE_ANON_KEY dari Dashboard Supabase
 * (Project Settings > API)
 * ==============================================================
 */

const SUPABASE_URL = "https://fbvgqatwlrbrcvezecpw.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_stjBsx6llZS9Z6N7vKqLwA_mB7kp-66";

if (typeof supabase !== "undefined" && SUPABASE_URL.startsWith("https://")) {
    window.supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
    window.supabaseClient = null;
    console.warn("Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_ANON_KEY di js/supabase-config.js");
}
