# Concreazy

A phone app (PWA) for logging concrete orders through the day and tracking the float, the concrete left over from jobs.

- **Float** at the top carries over from the previous day and goes up or down as amounts are confirmed back to it. "Set opening float" overrides the carried-over figure for a day.
- **Add order** logs a load: amount (m³), strength (40 to 120 MPa in fives), truck number (optional). The time is stamped on add.
- Tap a load to enter the job amount, see the expected spill off, confirm or edit the amount back to float, set the lorry status, and tick the load off as complete.
- Swipe, or use the arrows, to look back at past days.

## Stack

Vite + React + TypeScript, Supabase for data, hosted on Vercel (framework preset: Vite, no settings needed).

Tables live in Supabase as `concreazy_days` and `concreazy_loads`, with the function `concreazy_opening_float`. The schema is in `supabase/schema.sql`. There is no login yet, so the tables are open to anyone who has the app.

## Develop

```
npm install
npm run dev
npm test
```

To point at a different Supabase project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`.
