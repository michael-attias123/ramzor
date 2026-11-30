# פריסת רמזור לאוויר

רמזור באוויר בנוי משני חלקים:
- **Supabase:** מסד הנתונים וההתחברות. פרויקט שני בחשבון החינמי.
- **Cloudflare Pages:** האתר עצמו. חינמי.

הענף `production` הוא מה שבאוויר. כל push אליו בונה את האתר מחדש ב-Cloudflare, ואם השתנו מיגרציות, ה-workflow `deploy-db` מריץ אותן על מסד הנתונים (אחרי שבדיקות המסד עוברות). שיפורים נעשים בענף נפרד ונכנסים ל-`production` ב-PR.

צריך לעשות את השלבים האלה פעם אחת, לפי הסדר.

## 1. פרויקט Supabase

1. ב-[dashboard של Supabase](https://supabase.com/dashboard): **New project**.
2. שם: `ramzor`. אזור: **Central EU (Frankfurt)**.
3. סיסמת מסד הנתונים: ללחוץ **Generate a password** ולשמור אותה במנהל הסיסמאות. היא לא מוצגת שוב.
4. לחכות שהפרויקט יעלה (כדקה או שתיים).

## 2. הגדרות התחברות ב-Supabase

אין הרשמה פתוחה: את המורים יוצרים בסקריפט (שלב 6).

1. **Authentication → Sign In / Providers → Email:**
   - **Enable Email provider:** פועל.
   - **Allow new users to sign up:** כבוי.
   - **Confirm email:** כבוי.
2. **Authentication → URL Configuration → Site URL:** כתובת האתר משלב 5 (אפשר לחזור לזה אחרי שלב 5).

## 3. הסוד של המיגרציות ב-GitHub

1. בפרויקט ב-Supabase: **Connect** (למעלה) → **Session pooler** (לא Direct connection: GitHub לא מגיע אליו). להעתיק את ה-URI ולהחליף בו את `[YOUR-PASSWORD]` בסיסמה משלב 1.
2. במחשב, מתיקיית הפרויקט:
   ```powershell
   gh secret set SUPABASE_DB_URL --repo michael-attias123/ramzor
   ```
   להדביק את ה-URI כשמתבקשים. הוא לא מוצג על המסך.
3. להריץ את המיגרציות בפעם הראשונה:
   ```powershell
   gh workflow run deploy-db.yml --repo michael-attias123/ramzor --ref production
   ```
   ולוודא שהריצה ירוקה: `gh run list --repo michael-attias123/ramzor --workflow deploy-db.yml --limit 1`.

## 4. המפתחות הציבוריים של האתר

בפרויקט ב-Supabase: **Project Settings → API Keys**. צריך שניים:
- **Project URL** (מתחיל ב-`https://` ונגמר ב-`.supabase.co`, נמצא גם ב-**Project Settings → Data API**).
- **Publishable key** (או anon key). הוא ציבורי מעצם הגדרתו: הוא נכנס לקוד שבדפדפן, וההרשאות נאכפות במסד הנתונים.

**לא** להשתמש כאן ב-secret key או ב-service_role.

## 5. Cloudflare Pages

1. ב-[dashboard של Cloudflare](https://dash.cloudflare.com): **Workers & Pages → Create → Pages → Connect to Git**.
2. לתת ל-Cloudflare גישה לריפו `michael-attias123/ramzor` (הוא פרטי) ולבחור אותו.
3. הגדרות הבנייה:
   - **Production branch:** `production`
   - **Framework preset:** None
   - **Build command:** `pnpm build`
   - **Build output directory:** `dist`
   - **Root directory:** `web`
4. **Environment variables** (Production):
   - `VITE_SUPABASE_URL` = ה-Project URL משלב 4
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = ה-Publishable key משלב 4
   - `NODE_VERSION` = `22`
5. **Save and Deploy.** בסוף מקבלים כתובת כמו `https://ramzor-xxx.pages.dev`.
6. אחרי הפריסה: **Settings → Builds → Preview deployments → None**. כך ענפים אחרים לא נבנים לכתובות תצוגה מקדימה.
7. לחזור לשלב 2.2 ולכתוב את הכתובת הזו ב-Site URL.

## 6. המורה הראשון

1. בפרויקט ב-Supabase: **Project Settings → API Keys → Secret keys** (או service_role). זה מפתח עם כל ההרשאות: הוא נשאר רק במחשב שלך.
2. בשורש הפרויקט ליצור קובץ `.env.local` (הוא לא נכנס לגיט):
   ```
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<ה-secret key>
   ```
3. ליצור מורה וכיתה:
   ```powershell
   node scripts/add-teacher.mjs dana יא2
   ```
   הסקריפט מבקש סיסמה (פעמיים, היא לא מוצגת). המורה נכנס עם שם המשתמש `dana`.
4. אפשר למחוק את `.env.local` כשסיימת, ולהחזיר אותו כשצריך להוסיף מורה.

## אחרי זה

- **שיפורים:** בענף משלהם, ב-PR אל `production`. מיזוג ה-PR מעלה את הגרסה החדשה לאוויר.
- **שינוי במסד הנתונים:** מיגרציה חדשה בתיקייה `supabase/migrations`. היא רצה אוטומטית אחרי המיזוג. מיגרציה שכבר רצה לא עורכים: כותבים חדשה.
- **הפרויקט נרדם:** פרויקט חינמי ב-Supabase מושהה אחרי שבוע בלי שימוש. מחזירים אותו ב-dashboard (**Restore project**). הנתונים נשמרים.
- **גיבוי:** בתוכנית החינמית אין גיבוי אוטומטי שאפשר לשחזר ממנו. כדאי לייצא מדי פעם: **Database → Backups**, או `pg_dump` עם אותו URI.
