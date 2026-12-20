<div align="center">

# 🌐 استودیو اسکرولی‌تلینگ سه‌بعدی رامون طالع (Ramotale)

**اسکیل طراحی و ساخت وب‌سایت‌های تعاملی سه‌بعدی اسکرول‌محور (Scrollytelling) و صفحات فرود WebGL با نرخ فریم قفل‌شده ۶۰ تا ۱۲۰ FPS**  
*ساخته‌شده توسط **[رامون طالع](https://ramontale.com/)** — همراه با پایپ‌لاین تصویرسازی S1..S4، ریگ کاراکتر WebGL، نمایشگر ۳۶۰ درجه محصول و خروجی ۱۰۰٪ آفلاین تک‌فایلی.*

[![وب‌سایت](https://img.shields.io/badge/وب‌سایت-ramontale.com-DC2626?style=for-the-badge&logo=googlechrome&logoColor=white)](https://ramontale.com/)
[![WebGL2](https://img.shields.io/badge/WebGL2-60--120_FPS-0D9488?style=for-the-badge&logo=webgl&logoColor=white)](https://github.com/ramon-tale/ramotale)
[![Offline HTML](https://img.shields.io/badge/خروجی-HTML_آفلاین_تک‌فایلی-F59E0B?style=for-the-badge&logo=html5&logoColor=white)](https://github.com/ramon-tale/ramotale)

</div>

---

## ✨ معرفی اسکیل

این اسکیل به هوش مصنوعی (در **Antigravity**، **Gemini CLI**، **Claude Code**، **Cursor** و ابزارهای مشابه) یاد می‌دهد به جای صفحات ساده و کارت‌های تکراری، **سینمای سه‌بعدی تعاملی مبتنی بر اسکرول** بسازد؛ دنیاهایی تمام‌صفحه که در آن‌ها هر میلی‌متر اسکرول، دوربین پارالاکس، فیزیک آونگ، ریگ کاراکتر WebGL، چرخش ۳۶۰ درجه محصول، مسیرهای برداری خودکار و صحنه‌های چندپرده‌ای را با سرعت **۶۰ تا ۱۲۰ فریم بر ثانیه** هدایت می‌کند.

### قابلیت‌های کلیدی
* **ورود سه‌بعدی بدون متن در `p = 0`:** در لحظه باز شدن صفحه هیچ باکس تبلیغاتی یا متن مزاحمی روی صحنه نیست؛ کاربر مستقیماً وارد دنیای سه‌بعدی زنده می‌شود و متن‌ها به‌صورت سینمایی با اسکرول ظاهر می‌شوند.
* **ریگ کاراکتر WebGL به سبک Live2D (`webgl-character-rig.md`):** تغییر فرم مش استخوانی دو‌بعدی در WebGL با نفس کشیدن سینه، پلک زدن، فیزیک فنری نیوتنی برای اکسسوری‌ها، موج پارچه و چرخش صندلی در ۶۰–۱۲۰ FPS (بدون استفاده از اسپرایت‌شیت‌های کند ۸ فریمی).
* **نمایشگر ۳۶۰ درجه محصول (`webgl-360-surface.md`):** رندر استوانه‌ای WebGL2 برای چرخش نرم اشیا و محصولات متقارن بدون شبح یا پرش لبه.
* **پایپ‌لاین دارایی‌های `S1..S4` (`asset-pipeline.md`):** تولید صحنه‌های مادر ۱۶:۹ و جداسازی تمیز لایه‌ها همراه با حذف خودکار فایل‌های تکراری (SHA256)، ساخت `atlas.json` و پر کردن هوشمند پس‌زمینه (Anisotropic Inpainting).
* **موتور اسکرول بدون Reflow (`engine-60fps.md`):** یک حلقه `requestAnimationFrame` واحد به همراه `Lenis`، کش کردن اندازه‌ها در `measure()`، پورتال‌های دایره‌ای GPU و حذف پردازش پرده‌های غیرفعال.
* **خروجی ۱۰۰٪ آفلاین تک‌فایلی + تست خودکار FPS:** بسته‌بندی کل فونت‌ها (از جمله `Vazirmatn` برای فارسی)، تصاویر WebP، کد CSS و JS در یک فایل HTML مستقل و بررسی خودکار دسکتاپ (`1440×900`) و موبایل (`390×844`) با Playwright.

---

## 📥 دانلود و نصب

### روش ۱: نصب مستقیم با Git (پیشنهادی برای Antigravity و ایجنت‌های کدنویسی)

مخزن را مستقیم داخل پوشه اسکیل‌های ابزار خود کلون کنید:

**در ویندوز (PowerShell) برای Antigravity:**
```powershell
git clone https://github.com/ramon-tale/ramotale.git "$env:USERPROFILE\.gemini\config\skills\ramotale"
```

**در مک / لینوکس برای Antigravity:**
```bash
git clone https://github.com/ramon-tale/ramotale.git ~/.gemini/config/skills/ramotale
```

*(اگر از ابزارهای دیگر مثل Claude Code یا Cursor استفاده می‌کنید، کافیست مخزن را در پوشه `skills/ramotale` همان ابزار کلون کنید یا محتوای `SKILL.md` و `references/` را به پروژه اضافه کنید.)*

---

### روش ۲: دانلود مستقیم فایل ZIP از گیت‌هاب (بدون نیاز به Git)

1. در بالای همین صفحه گیت‌هاب روی دکمه سبز **`<> Code`** کلیک کنید.
2. گزینه **`Download ZIP`** را بزنید (`ramotale-main.zip`).
3. فایل را از حالت فشرده خارج کنید و نام پوشه را به **`ramotale`** تغییر دهید.
4. پوشه `ramotale` را در مسیر اسکیل‌های خود قرار دهید:
   * **ویندوز:** `C:\Users\<نام_کاربری>\.gemini\config\skills\ramotale`
   * **مک / لینوکس:** `~/.gemini/config/skills/ramotale`
5. مطمئن شوید فایل `SKILL.md` دقیقاً داخل پوشه `ramotale` قرار دارد (`.../skills/ramotale/SKILL.md`).

---

## 🎯 نحوه استفاده

پس از قرار دادن اسکیل در پوشه `skills`، کافیست در چت با ایجنت خود یکی از درخواست‌های زیر را بنویسید (به فارسی یا انگلیسی):

* *«یه لندینگ پیج سه‌بعدی اسکرول‌محور برای برندم بساز»*
* *«یه سایت تعاملی با کاراکتر متحرک WebGL و خروجی آفلاین طراحی کن»*
* *«یه صفحه کمپین خلاقانه (مثلاً یلدا یا معرفی محصول ۳۶۰ درجه) با اسکیل ramotale بساز»*
* *«پرامپت کامل ساخت این سایت اسکرول‌محور رو برای Cursor / Lovable / Bolt آماده کن»*

### اسکریپت‌های کمکی داخل مخزن

برای استفاده از اسکریپت‌های خودکار داخل پوشه `scripts/`، وجود **Node.js 20+** و پکیج‌های `sharp` (برای پردازش تصویر) و `playwright` (برای تست ۶۰ فریم) در پروژه لازم است:

1. **حذف فایل‌های تکراری و ساخت اطلس لایه‌ها (`prepare-atlas.mjs`):**
   ```bash
   node scripts/prepare-atlas.mjs --dedupe ./raw-assets
   ```
   *(همچنین توابع آن را می‌توانید داخل `prepare.mjs` پروژه‌تان برای برش دقیق WebP، ساخت `src/atlas.json` و پر کردن پس‌زمینه import کنید.)*

2. **تست خودکار ۶۰ FPS، وضعیت آفلاین و اسکرین‌شات دسکتاپ/موبایل (`verify-60fps.mjs`):**
   ```bash
   node scripts/verify-60fps.mjs ./dist/index.html ./shots --offline --hero-copy ".heroCopy" --max-avg-ms 22
   ```
   این اسکریپت در حالت کاملاً آفلاین صفحه را روی دسکتاپ و موبایل اسکرول می‌کند، درخواست‌های خارجی، تصاویر شکسته، سرریز افقی و نرخ فریم (بنچمارک ۱۲۰ فریمی) را بررسی کرده و اسکرین‌شات هر مرحله را در پوشه `shots/` ذخیره می‌کند.

---

## 📂 ساختار مخزن

```text
ramotale/
├── SKILL.md                              # دستورالعمل اصلی اسکیل و قوانین مهندسی ۶۰–۱۲۰ FPS
├── README.md                             # راهنمای فارسی معرفی، دانلود و نحوه استفاده
├── references/                           # راهنماهای تخصصی هر مرحله (بارگذاری مرحله‌ای)
│   ├── design-system.md                  # طراحی تایپوگرافی فارسی/انگلیسی، پالت رنگ و منحنی حرکت
│   ├── asset-pipeline.md                 # پایپ‌لاین S1..S4، جداسازی لایه‌ها و Inpainting پس‌زمینه
│   ├── engine-60fps.md                   # موتور اسکرول تک-rAF، ادغام Lenis و پورتال‌های GPU
│   ├── webgl-character-rig.md            # ریگ کاراکتر WebGL به سبک Live2D با فیزیک فنری
│   ├── webgl-360-surface.md              # رندر ۳۶۰ درجه استوانه‌ای WebGL2 برای محصولات
│   ├── scroll-patterns.md                # توالی فریم WebP، مسیرهای SVG و باندلر آفلاین share.mjs
│   ├── canvas-vfx-audio-finale.md        # ذرات Canvas، صداگذاری Web Audio و فینال امضای ذره‌ای
│   └── handoff-prompts.md                # قالب پرامپت کامل برای Cursor، Lovable، Bolt و v0
└── scripts/
    ├── prepare-atlas.mjs                 # حذف تکراری‌های SHA256، برش اطلس و ترمیم پس‌زمینه
    └── verify-60fps.mjs                  # تست خودکار Playwright، بنچمارک ۶۰FPS و عکسبرداری QA
```

---

<div align="center">
ساخته‌شده توسط <a href="https://ramontale.com/">رامون طالع (Ramontale.com)</a> • <a href="https://www.youtube.com/@RamonTale">یوتیوب</a> • <a href="https://ble.ir/Ramontaleco">بله</a>
</div>
