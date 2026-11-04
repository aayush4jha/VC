-- Live share prices on the Portfolio page for listed companies.
--
-- The Google Finance quote link for a company — e.g.
-- https://www.google.com/finance/quote/RELIANCE:NSE — set from the Portfolio
-- page's "Listed holdings" panel. A company with a link shows its live price,
-- and our holding at that price.
--
-- Run this in the Supabase SQL Editor. Safe to run more than once.

ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS stock_quote_url TEXT;
