# Study app: setup (tech team ke liye)

Lagbhag 30 minute. Har step ke baad "Check" zaroor karein.

## 1. Supabase (database)
1. supabase.com par **institute ke email** se account banayein, phir **New project**.
2. Region: **South Asia (Mumbai)**. Database password password manager mein rakhein.
3. **SQL Editor > New query** kholein, `supabase/schema.sql` ka poora text paste karke **Run** dabayein.
4. Naye query mein har admin ke liye ek line chalayein (chhote akshar, password kam se kam 10):
   ```sql
   select create_admin('ahmed', 'yahan-lamba-password');
   ```
   Run ke baad query ka text mita dein, kyunki SQL Editor use save kar leta hai.
5. **Settings > API Keys** se **Secret key** (`sb_secret_...`) copy karein. Project URL `https://xxxx.supabase.co` **Connect** button mein milega.

**Check:** Table Editor mein `students` table dikhe aur us par RLS on ho.

## 2. Vercel (website)
Is folder mein terminal kholein (Node 20+ chahiye):
```bash
npx vercel login
npx vercel                 # sawalon par default rakhein; preview banega
npx vercel env add SUPABASE_URL production
npx vercel env add SUPABASE_SECRET_KEY production
npx vercel --prod          # keys daalne ke baad hi
```
Vercel ka free (Hobby) plan sirf non-commercial kaam ke liye hai, isliye Pro plan lein.

Secret key sirf Vercel mein daalein. WhatsApp, GitHub ya code mein kabhi nahi: is key se poora student data khulta hai.

**Check:** `https://<project>.vercel.app/account` par test account bane, aur `/admin` par admin login ho.

## 3. Domain
1. Vercel > Project > **Settings > Domains** mein `study.ahmedsinstitute.in` add karein.
2. Vercel jo **CNAME** record dikhaye, wahi domain ke DNS mein daalein (name: `study`).
3. Baaki DNS records ko haath na lagayein, warna website, ERP ya email band ho sakta hai.

## 4. Launch se pehle, 5-10 phones par
- [ ] Instagram DM aur WhatsApp ke andar se link khol kar signup
- [ ] Tick karein, doosre phone par login karein, tick wahan dikhe
- [ ] Instagram ke andar guide PDF khulta hai ya upar "Open in browser" ka note dikhta hai
- [ ] 5 baar galat PIN: number lock ho
- [ ] Admin: naya PIN dena, Excel download
- [ ] Test accounts admin se delete karein

## Links
| Kaam | Link |
|---|---|
| Sab groups | `/` |
| Seedha tracker | `/mpc1` `/bipc1` `/cec1` `/mpc2` `/bipc2` `/cec2` |
| Guides | `/guides` (sirf ek group: `/guides?g=cec`) |
| Admin | `/admin` |

Har reel ya poster ka alag naam link mein jodein: `/mpc1?src=reel1`. Admin mein "Came from" mein wahi naam dikhega.

## Rozmarra
- **Bachcha PIN bhool gaya:** `/admin` > naam > **Give a new PIN**. Naya PIN sirf usi number par call karke batayein.
- **Admin password badalna ya unlock:** step 1.4 wali line naye password ke saath dobara chalayein.
- **Admin hatana:** `delete from admins where username = 'naam';`
- **Kisne kya kiya:** `admin_log` table.
- **Guide badalna:** `public/guides/` mein usi naam se PDF rakhein, phir `npx vercel --prod`.
- **Backup:** Supabase free plan ke backup par bharosa na karein. Hafte mein ek baar admin se list download karein.
- **WhatsApp number** badalna ho to `public/common.js` ki `WHATSAPP` line aur `public/*.html` ke `wa.me` links dono badlein.

## Kaise bana hai
- `public/`: pages, bina framework aur build ke. `api/app.js`: ek hi server function. `supabase/schema.sql`: tables aur saare rules.
- Phone kabhi seedha Supabase se baat nahi karta, sab `api/app.js` se jata hai. Isse student ek doosre ka data nahi padh sakte, aur Feb 2026 jaisa ISP block (jab Jio/Airtel par supabase.co band hua tha) app ko nahi rokna chahiye.
- `tools/content.py`: project folder se plans aur guides dobara banata hai. Aam tor par zaroorat nahi.
