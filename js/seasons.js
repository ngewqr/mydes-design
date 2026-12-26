// Every seasonal date on the site, in one place. Times are Melbourne midnights.
// Used by the studio banner (shared/announce.js), the tree (js/app.js) and the paper-cut window (js/cny/app.js).
// The database has matching closing dates in its insert rules (supabase/schema.sql, supabase/cny.sql).
export const TREE_CLOSES = new Date('2026-12-26T00:00:00+11:00'); // the day after Christmas
export const CNY_OPENS = new Date('2027-01-13T00:00:00+11:00');
export const CNY_CLOSES = new Date('2027-02-21T00:00:00+11:00'); // after the Lantern Festival
