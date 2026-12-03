-- ==============================================================
-- IGGO KULINER — SUPABASE DATABASE SCHEMA
-- Salin dan jalankan seluruh script ini di SQL Editor Supabase
-- ==============================================================

-- 1. Tabel Profiles (Terhubung ke Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    nama TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL DEFAULT 'pelanggan' CHECK (role IN ('pelanggan', 'kasir', 'admin')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabel Members (Data Kartu Member & Stempel Loyalitas)
CREATE TABLE IF NOT EXISTS public.members (
    id TEXT PRIMARY KEY, -- Contoh: IGK-001
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    nama TEXT NOT NULL,
    no_hp TEXT,
    alamat TEXT,
    instagram TEXT,
    email TEXT,
    total_cap INTEGER NOT NULL DEFAULT 0 CHECK (total_cap >= 0 AND total_cap <= 10),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabel Transaksi Stempel (Riwayat Kasir)
CREATE TABLE IF NOT EXISTS public.stamp_transactions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    member_id TEXT REFERENCES public.members(id) ON DELETE CASCADE,
    kasir_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    cap_added INTEGER NOT NULL DEFAULT 1,
    cap_after INTEGER NOT NULL,
    reward_claimed TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Aktifkan Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stamp_transactions ENABLE ROW LEVEL SECURITY;

-- Policy Sederhana untuk Operasional Web
CREATE POLICY "Profiles dapat dibaca oleh user terautentikasi"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "User dapat update profil sendiri"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id);

CREATE POLICY "Admin dapat menghapus akun kasir"
    ON public.profiles FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Members dibaca pemilik sendiri atau Kasir & Admin"
    ON public.members FOR SELECT
    TO authenticated
    USING (
        auth.uid() = user_id
        OR lower(COALESCE(email, '')) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        OR EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role IN ('kasir', 'admin')
        )
    );

CREATE POLICY "Pelanggan terautentikasi dapat mendaftar member baru"
    ON public.members FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Kasir, Admin, atau pemilik sinkron user_id dapat update members"
    ON public.members FOR UPDATE
    TO authenticated
    USING (
        lower(COALESCE(email, '')) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        OR EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role IN ('kasir', 'admin')
        )
    );

CREATE POLICY "Hanya Admin dapat menghapus members"
    ON public.members FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Hanya Kasir & Admin dapat mencatat transaksi stempel"
    ON public.stamp_transactions FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role IN ('kasir', 'admin')
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = auth.uid() AND role IN ('kasir', 'admin')
        )
    );

CREATE POLICY "Pelanggan dapat melihat riwayat stempel miliknya sendiri"
    ON public.stamp_transactions FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.members m
            WHERE m.id = stamp_transactions.member_id
              AND (
                  m.user_id = auth.uid()
                  OR lower(COALESCE(m.email, '')) = lower(COALESCE(auth.jwt() ->> 'email', ''))
              )
        )
    );

-- 5. Trigger Otomatis: Buat baris di public.profiles saat user baru mendaftar
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, nama, email, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'nama', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'role', 'pelanggan')
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. RPC Aman untuk Scan QR Publik (Hanya mengembalikan id, nama, total_cap, created_at tanpa no_hp/alamat/email)
CREATE OR REPLACE FUNCTION public.get_public_pass(p_member_id TEXT)
RETURNS TABLE (id TEXT, nama TEXT, total_cap INTEGER, created_at TIMESTAMPTZ) AS $$
BEGIN
    RETURN QUERY
    SELECT m.id, m.nama, m.total_cap, m.created_at
    FROM public.members m
    WHERE lower(m.id) = lower(p_member_id)
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_public_pass(TEXT) TO anon, authenticated;

-- 7. RPC Aman untuk Mendapatkan Nomor Urut IGK Berikutnya (Tanpa Membuka Data Member Lain)
CREATE OR REPLACE FUNCTION public.get_next_member_number()
RETURNS INTEGER AS $$
DECLARE
    max_num INTEGER;
BEGIN
    SELECT COALESCE(MAX(CAST(SUBSTRING(id FROM '([0-9]+)$') AS INTEGER)), 0)
    INTO max_num
    FROM public.members
    WHERE id ~* '^IGK-[0-9]+$';
    RETURN max_num + 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
