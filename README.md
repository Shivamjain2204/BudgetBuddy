# Budget Buddy

A monthly budget app built with **React Native (Expo SDK 58)** and **Supabase**. Dark theme. Runs on phones (Expo Go) and in the browser.

## Features

| # | Feature | Where |
|---|---|---|
| 1 | Switch between months (‹ ›) | Home, Transactions, Budget |
| 2 | Edit any entry (tap it), delete (long-press, or the Delete button) | Transactions, Home → Recent |
| 3 | Search + filter by type or category | Transactions |
| 4 | Friendly empty states | Everywhere |
| 5 | Charts: donut by category + daily spending (daily limit line, running total vs budget pace, tap a day) | Home |
| 6 | Income tracking + savings (Income − Expenses) | Add → Income, Home |
| 7 | Recurring payments, added automatically every month | Budget → Recurring payments |
| 8 | Limit alerts at 80% and when you go over | After saving an expense + Home banner |
| 9 | Export to Excel (CSV) and a dark-theme PDF report | Transactions |
| 10 | AI bill scan: photo of a bill fills in the expense | Add → Scan bill |
| 11 | Shared budgets with live updates | Budget → Share budget |
| 12 | Offline mode: saved data + expenses queue and upload later | Automatic |
| 13 | AI money tips for the month | Home |
| 14 | Light / dark / system theme | Budget → Appearance |

## Folder structure

```
src/
  app/                         <- every file here is a screen (Expo Router)
    _layout.tsx                <- providers + stack
    add-expense.tsx            <- add / edit entry, income, AI bill scan
    recurring.tsx              <- recurring payments
    share.tsx                  <- shared budget
    (auth)/login.tsx, signup.tsx
    (tabs)/index.tsx           <- Home: summary, alerts, AI tips, charts
    (tabs)/transactions.tsx    <- search, filter, export
    (tabs)/budget.tsx          <- budget, category limits, tools, log out
  components/
    ui.tsx                     <- Button, Input, Card, ProgressBar
    common.tsx                 <- MonthSwitcher, BudgetSwitcher, OfflineBanner, Chip, EmptyState
    charts.tsx                 <- DonutChart (react-native-svg)
    spending-trend.tsx         <- daily spending chart + stats
    date-picker.tsx            <- calendar date picker
  lib/
    supabase.ts                <- Supabase client
    auth.tsx                   <- login session
    app-state.tsx              <- selected month, whose budget, online/offline, live updates
    api.ts                     <- all database + AI calls
    offline.ts                 <- cache + offline queue
    export.ts                  <- CSV + PDF
    alert.ts                   <- pop-ups that work on phone and web
    theme.ts                   <- light/dark colours + theme switch
    format.ts
supabase/
  schema.sql                   <- first setup (tables, RLS, default categories)
  migration-v2.sql             <- update for income, recurring, sharing, live updates
  migration-v3.sql             <- shared budgets show names instead of emails
  functions/ai-assistant/      <- Edge Function for AI bill scan + AI tips
```

## Setup

### Basic (needed)
1. `npm install`
2. Supabase → **SQL Editor**: run `supabase/schema.sql`, then `supabase/migration-v2.sql`, then `supabase/migration-v3.sql` (each once, in this order)
3. Create `.env` with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`
4. `npx expo start -c` → scan the QR with Expo Go, or press `w` for the browser

### AI features (bill scan + money tips)
1. Get a Claude API key at console.anthropic.com
2. In the project folder:
   ```
   npx supabase login
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-xxxx --project-ref qxzqstfsdqcvienskfbp
   npx supabase functions deploy ai-assistant --project-ref qxzqstfsdqcvienskfbp
   ```
   (Optional: set `AI_MODEL` the same way to use a different Claude model.)
