// Site settings. The Supabase anon key is public by design: row-level security in
// supabase/schema.sql limits it to reading visible ornaments, hanging new ones and reporting.
// Add ?demo to the page address to use this browser's storage instead.
export const CONFIG = {
  supabaseUrl: 'https://grjwmcjbyfbdjndjqpsw.supabase.co',
  supabaseAnonKey:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdyandtY2pieWZiZGpuZGpxcHN3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNTgxNDYsImV4cCI6MjExMTgzNDE0Nn0.rDvH6GoR6TXZW2AR6A_PzXe5I3FEeFLH-dBTzet7Zp4',
  imageBucket: 'ornament-images',
  year: 2026,
  maxNote: 120,
  maxFrom: 40,
  maxName: 14
};
