# مُسرّع التبويب — Tab Video Speed

إضافة متصفح (Chrome / Brave / Edge) خفيفة وهادئة لتسريع مقاطع الفيديو **في التبويب المحدد فقط** دون التأثير على أي صفحة أو نافذة أخرى مفتوحة بجانبه.

## المميزات
- **عزل كامل لكل صفحة (Per-Tab):** افتح صفحتين جنب بعض (حتى لو نفس الموقع) وسرّع واحدة فقط بينما تبقى الثانية على `1x`.
- **دعم جميع المشغلات:** تعمل مع يوتيوب ومنصات الكورسات المحمية، بما فيها الفيديوهات داخل `iframe` و`Shadow DOM` المفتوح والمغلق.
- **سرعة افتراضية لكل موقع:** احفظ سرعة افتراضية لأي موقع ليشتغل تلقائياً بها كل مرة، مع إمكانية إرجاع أي تبويب منفرد إلى `1x` بدون التأثير على باقي التبويبات.
- **تحكم مرن:** سرعات من `0.25x` حتى `16x` مع أزرار سريعة، ضبط دقيق (`±0.1x`)، وإمكانية كتابة أي رقم مخصص مباشرة.
- **خصوصية كاملة:** لا تجمع أي بيانات ولا تتصل بأي خادم خارجي؛ كل الإعدادات تُحفظ محلياً في المتصفح فقط.

## طريقة التثبيت
1. حمّل المشروع كملف ZIP وفك الضغط عنه (أو حمّل آخر إصدار من قسم **Releases**).
2. افتح صفحة الإضافات في متصفحك:
   - في **Chrome**: `chrome://extensions`
   - في **Brave**: `brave://extensions`
   - في **Edge**: `edge://extensions`
3. فعّل **وضع المطوّر (Developer mode)**.
4. اضغط **تحميل إضافة غير محزّمة (Load unpacked)** واختر مجلد الإضافة.

## اختصارات لوحة المفاتيح (داخل الصفحة النشطة فقط — بزر Alt الأيمن فقط)
| الاختصار | الوظيفة |
| --- | --- |
| `Right Alt + ]` (`د`) | زيادة السرعة `+0.25x` |
| `Right Alt + [` (`ج`) | تقليل السرعة `-0.25x` |
| `Right Alt + \` | إرجاع السرعة الطبيعية `1x` |

---

## English Summary
A minimal Manifest V3 browser extension for Chromium browsers (Chrome, Brave, Edge) that controls video playback speed **per tab** without affecting side-by-side windows, supports protected course players (`iframe` + open/closed `Shadow DOM`), and lets you save per-site default speeds locally with zero data collection.
