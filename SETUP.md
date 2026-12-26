# Setup

## 1. Put the app on your iPhone
1. Open https://dr-sam-g.github.io/my-coach-fitness-web-app/ in **Safari**.
2. Tap **Share** (square with an arrow).
3. Tap **Add to Home Screen**, then **Add**.
4. Open **My Coach** from the home screen from now on. Safari and the home screen app keep separate data, so do the interview there.

## 2. Reminders (optional, about 10 minutes, best on a computer)
Everything else works without this. It needs a **new, free** Supabase project. Do not use an existing one.

**Create the project**
1. Open supabase.com and sign in.
2. Tap the organisation name at the top, then **New organization**. Name it `My Coach`, choose the plan **Free**, tap **Create**.
3. Tap **New project**. Name: `my-coach`. Tap **Generate a password** and keep it in your password app. Region: Central Europe (Zurich) or the nearest. Tap **Create new project** and wait about two minutes.

**Add the database part**
1. In the left menu tap **SQL Editor**.
2. Open `supabase/setup.sql` in this repository, tap the **copy** symbol, and paste it into the editor.
3. Tap **Run**. The result should show one row and no red text.

**Add the sender**
1. In the left menu tap **Edge Functions**, then **Deploy a new function**, then **Via Editor**.
2. Function name: `coach-push` (exactly).
3. Delete the example code. Copy all of `supabase/functions/coach-push/index.ts` and paste it.
4. Tap **Deploy function**.
5. Open the function, then its **Details** or **Settings**, turn **Verify JWT** (also called "Enforce JWT verification") **off**, and save. The function does its own checks.

**Connect the app**
1. In Supabase open **Project Settings**, then **Data API** (or tap **Connect**), and copy the **Project URL**. It looks like `https://abcdefghijklmnopqrst.supabase.co`.
2. On your iPhone open **My Coach** from the home screen, tap **More**, then **Reminders**, paste the address and tap **Connect**.
3. Tap **Turn on reminders**, then **Allow**.
4. Tap **Send a test**. A notification should arrive within seconds.

Good to know
- You never need to copy a key. The function makes its own and keeps it in Supabase's vault.
- Free projects can be paused after about a week without use. The app contacts the sender when your plan changes. If reminders stop, open Supabase and tap **Restore project**.
- Button names in Supabase change now and then. Look for the closest match.
- To switch everything off: **Turn off** in the app, then delete the Supabase project.
