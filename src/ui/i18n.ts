import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export type Lang = 'en' | 'ar';
export interface Ui { lang: Lang; calm: boolean; fonts: number; ready?: boolean }
export const UiCtx = createContext<Ui>({ lang: 'en', calm: false, fonts: 0 });
export const useUi = () => useContext(UiCtx);

const S = {
  title: ['Machine Dynamics', 'Machine Dynamics'], sub: ['Graphical analysis, step by step', 'التحليل الرسومي خطوة بخطوة'],
  problems: ['Problems', 'المسائل'], solution: ['Solution', 'الحل'], tryit: ['Try it yourself', 'جرّب بنفسك'], report: ['Report', 'التقرير'], quiz: ['Quiz', 'اختبار'],
  ch3: ['Chapter 3: Velocity and acceleration', 'الفصل 3: السرعة والتسارع'], ch4: ['Chapter 4: Forces', 'الفصل 4: القوى'], slide: ['Slides', 'السلايدات'], soon: ['after the review', 'بعد المراجعة'],
  find: ['Find', 'المطلوب'], given: ['Given data', 'المعطيات'], edit: ['Change the numbers', 'غيّر الأرقام'], close: ['Close', 'إغلاق'], reset: ['Slide values', 'قيم السلايد'], hint_edit: ['Every number can be changed. The whole solution is recalculated.', 'كل رقم قابل للتغيير، ويُعاد حساب الحل كاملًا.'],
  step: ['Step', 'الخطوة'], of: ['of', 'من'], next: ['Next', 'التالي'], back: ['Back', 'السابق'], all: ['Show all', 'عرض الكل'], one: ['One by one', 'خطوة بخطوة'], why: ['Why?', 'لماذا؟'], optional: ['Optional: beyond the question', 'إضافي: أبعد من المطلوب'], case: ['Only this load acts:', 'هذا الحمل فقط يؤثر:'],
  data: ['Data', 'المعطيات'], vel: ['Velocity', 'السرعة'], cor: ['Coriolis', 'Coriolis'], acc: ['Acceleration', 'التسارع'], static: ['Free bodies', 'الأجسام الحرة'], inertia: ['Inertia', 'القصور'], force: ['Force polygon', 'مضلع القوى'], result: ['Torque', 'العزم'],
  results: ['Results', 'النتائج'], quantity: ['Quantity', 'الكمية'], value: ['Value', 'القيمة'], direction: ['Direction', 'الاتجاه'], verified: ['Two independent methods agree on every value.', 'طريقتان مستقلتان تتفقان على كل قيمة.'],
  check: ['Check', 'تحقق'], yours: ['Your answer', 'جوابك'], dir: ['Direction', 'الاتجاه'], show: ['Show the worked step', 'اعرض الخطوة محلولة'], cont: ['Continue', 'متابعة'], right: ['Correct.', 'صحيح.'], zoomnote: ['Enlarged, so do not measure here. The lengths are those of the full diagram.', 'هذا الشكل مكبّر فلا تقِس عليه. الأطوال المكتوبة هي أطوال المخطط الكامل.'], notnum: ['This is not a number yet. The drawing still uses the last value.', 'هذا ليس رقمًا بعد. الرسم ما زال يستخدم آخر قيمة.'], needval: ['Enter a number first.', 'أدخل رقمًا أولًا.'], needdir: ['Now pick a direction.', 'اختر الاتجاه.'], pick: ['Pick one answer.', 'اختر إجابة.'],
  valok: ['The value is right.', 'القيمة صحيحة.'], dirok: ['The direction is right.', 'الاتجاه صحيح.'], valbad: ['The value is not right yet.', 'القيمة ليست صحيحة بعد.'], dirbad: ['The direction is not right yet.', 'الاتجاه ليس صحيحًا بعد.'], eqhint: ['Use this equation:', 'استخدم هذه المعادلة:'], shown: ['Worked step shown.', 'عُرضت الخطوة محلولة.'], tol: ['Answers within 2% are accepted.', 'تُقبل الإجابة ضمن 2%.'],
  done: ['You finished this problem.', 'أنهيت هذه المسألة.'], score: ['Solved on the first try', 'حُلّت من أول محاولة'], again: ['Start again', 'ابدأ من جديد'], seeSol: ['See the full solution', 'شاهد الحل كاملًا'], notasks: ['Nothing to calculate here. Look at the drawing, then continue.', 'لا شيء للحساب هنا. انظر إلى الرسم ثم تابع.'], yourturn: ['Your turn', 'دورك'],
  print: ['Print or save as PDF', 'اطبع أو احفظ PDF'], name: ['Student name (optional)', 'اسم الطالب (اختياري)'], sid: ['Student ID (optional)', 'الرقم الجامعي (اختياري)'], private: ['The name and ID stay on this page. They are never stored or sent.', 'الاسم والرقم يبقيان في هذه الصفحة فقط ولا يُحفظان ولا يُرسلان.'], printhint: ['In the print window choose A4, scale 100%, then "Save as PDF".', 'في نافذة الطباعة اختر A4 بمقياس 100% ثم "Save as PDF".'],
  onpage: ['On this page', 'على هذه الصفحة'], square: ['One square is 10 mm.', 'المربع الواحد 10 mm.'], steps: ['Solution steps', 'خطوات الحل'], diagrams: ['Diagrams to scale', 'المخططات بالمقياس'], mech: ['Mechanism', 'الآلية'],
  cannot: ['This mechanism cannot be solved', 'لا يمكن حل هذه الآلية'], changeone: ['Change one of the marked values, or go back to the slide values.', 'غيّر إحدى القيم المحددة أو ارجع إلى قيم السلايد.'],
  help: ['Help', 'مساعدة'], open: ['Open', 'افتح'], option: ['Option', 'الخيار'],
  pcode: ['Problem code', 'رمز المسألة'], pcodehint: ['This code keeps your numbers. Send the code or the link, and the same problem opens.', 'هذا الرمز يحفظ أرقامك. أرسل الرمز أو الرابط فتُفتح المسألة نفسها.'], copycode: ['Copy code', 'انسخ الرمز'], copylink: ['Copy link', 'انسخ الرابط'], copied: ['Copied', 'تم النسخ'], copyfail: ['Select it and copy', 'حدّده وانسخه'], havecode: ['Have a problem or quiz code?', 'لديك رمز مسألة أو اختبار؟'],
  questions: ['Questions', 'الأسئلة'], question: ['Question', 'السؤال'], qpoly: ['Choose the polygon', 'اختر المضلع'], qval: ['Find the value', 'أوجد القيمة'], qang: ['Find the angle', 'أوجد الزاوية'], qspin: ['Find the sense', 'أوجد اتجاه الدوران'],
  rightone: ['correct', 'صحيح'], wrongone: ['wrong', 'خطأ'], notright: ['Not correct.', 'غير صحيح.'], answeris: ['The correct answer is', 'الإجابة الصحيحة هي'], workedstep: ['Show this step worked out', 'اعرض هذه الخطوة محلولة'],
  quizdone: ['Quiz finished', 'انتهى الاختبار'], yourscore: ['Your score', 'نتيجتك'], unanswered: ['Questions without an answer:', 'أسئلة بدون إجابة:'], newquiz: ['New quiz', 'اختبار جديد'], quizcode: ['Quiz code', 'رمز الاختبار'], finish: ['Finish', 'إنهاء'],
  skip: ['Skip', 'تخطَّ'], start: ['Start', 'ابدأ'],
  t1: ['Pick a problem', 'اختر مسألة'], t1b: ['The list at the top has all 23 problems of Chapters 3 and 4.', 'القائمة في الأعلى فيها كل المسائل الـ 23 من الفصلين 3 و 4.'],
  t2: ['Follow the drawing', 'تابع الرسم'], t2b: ['Each step draws one thing. Tap any vector to see it in the equation, the diagram and the mechanism.', 'كل خطوة ترسم شيئًا واحدًا. اضغط على أي متجه لتراه في المعادلة والمخطط والآلية.'],
  t3: ['Test yourself', 'اختبر نفسك'], t3b: ['"Try it yourself" gives you hints when you make a mistake. "Quiz" gives new numbers every time. "Report" prints the full solution.', '"جرّب بنفسك" يعطيك تلميحًا عند الخطأ. "اختبار" يعطيك أرقامًا جديدة كل مرة. "التقرير" يطبع الحل كاملًا.'],
  t4: ['Change and share', 'غيّر وشارك'], t4b: ['Open "Change the numbers" to edit the data. The problem code there opens the same numbers on any device.', 'افتح "غيّر الأرقام" لتعديل المعطيات. رمز المسألة هناك يفتح الأرقام نفسها على أي جهاز.'],
  legend: ['Tap a vector to see it in the equation, the diagram and the mechanism.', 'اضغط على أي متجه لتراه في المعادلة والمخطط والآلية.'],
  credit: ['Based on the MENG 364 course material of Dr. Ayman Sadoun. Developed by Zeyad Khalid Banuwas', 'Based on the MENG 364 course material of Dr. Ayman Sadoun. Developed by Zeyad Khalid Banuwas'],
} satisfies Record<string, [string, string]>;
export type Key = keyof typeof S;
export const tr = (lang: Lang, k: Key) => S[k][lang === 'ar' ? 1 : 0];
export const useT = () => { const { lang } = useUi(); return (k: Key) => tr(lang, k); };
