-- ══════════════════════════════════════════════════════════════
-- VC Platform Factory — storage
-- ══════════════════════════════════════════════════════════════
--
-- The one private bucket every stored file lands in: decks sent over
-- WhatsApp, note images and attachments, legal documents and fund workbooks.
-- The original platform created it lazily on the first upload, which still
-- happens if it is missing; creating it here means a fresh instance's storage
-- exists, private, before anyone uploads anything.
--
-- No storage policies are needed: browsers upload through signed URLs issued
-- by service-role API routes, and files are read back the same way.

INSERT INTO storage.buckets (id, name, public)
VALUES ('company-documents', 'company-documents', false)
ON CONFLICT (id) DO NOTHING;
