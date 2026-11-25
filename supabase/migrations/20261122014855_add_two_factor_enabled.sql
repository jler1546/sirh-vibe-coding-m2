/*
# Add two_factor_enabled column to sirh_employee_private_data

1. Modified Tables
- `sirh_employee_private_data`: add `two_factor_enabled` boolean column, default false.
  When true, the user must complete an email OTP challenge after successful password
  verification before a session is opened.

2. Security
- No new tables. RLS already enabled on sirh_employee_private_data.
- Add UPDATE grant on the new column to `authenticated` so users can toggle their own 2FA
  (existing RLS policies on the table already scope rows by ownership).
*/

ALTER TABLE sirh_employee_private_data
  ADD COLUMN IF NOT EXISTS two_factor_enabled boolean NOT NULL DEFAULT false;

-- Ensure authenticated users can update their own 2FA preference (column-level).
-- The table's existing SELECT/UPDATE policies already enforce ownership via auth.uid().
GRANT UPDATE (two_factor_enabled) ON sirh_employee_private_data TO authenticated;