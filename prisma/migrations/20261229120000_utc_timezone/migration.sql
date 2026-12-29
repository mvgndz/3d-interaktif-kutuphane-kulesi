-- Zaman sütunları saat dilimi taşımaz ve UTC kabul edilir. Uygulama bunu her bağlantıda ister; ancak
-- bağlantı havuzları (Neon, PgBouncer) oturum ayarını iletmeyebilir. Varsayılan bu yüzden veritabanına yazılır.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC');
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Veritabanının sahibi değilsiniz; saat dilimi her bağlantıda ayrıca ayarlanır.';
END
$$;
