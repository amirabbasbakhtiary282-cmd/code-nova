import { spawnSync } from "node:child_process";
import vm from "node:vm";
import ts from "typescript";
import postcss from "postcss";
import { courses } from "../src/content/courses/courses";
import { exerciseSlugFor, exercisesOf, getLessonsForCourse, lessonExercises } from "../src/content/courses";
import type { CodeLanguage, Lesson, LessonCodeExample } from "../src/types";

const expectedLessonCounts: Record<string, number> = {
  "html-basics": 12,
  "css-fundamentals": 12,
  "js-intro": 12,
  react: 8,
  "git-github": 6,
  typescript: 6,
  nodejs: 6,
  python: 8,
  sql: 6,
  algorithms: 6,
};

const preservedLessonSlugs: Record<string, string[]> = {
  "html-basics": [
    "what-is-html", "html-document-structure", "text-tags", "links-and-images", "lists", "tables",
    "forms", "semantic-tags", "audio-and-video", "iframe-and-embed", "meta-tags-and-seo", "accessibility-basics",
  ],
  "css-fundamentals": [
    "what-is-css", "selectors", "color-background-text", "box-model", "flexbox-layout", "grid-layout",
    "responsive-media-queries", "transitions-and-basic-animation",
  ],
  "js-intro": [
    "what-is-javascript", "variables-and-types", "operators", "if-else", "loops", "functions", "arrays", "objects",
  ],
};

const errors: string[] = [];
const warnings: string[] = [];
const pythonExamples: Array<{ kind: "python"; where: string; code: string; expectedOutput?: string }> = [];
const sqlExamples: Array<{ kind: "sql"; where: string; code: string }> = [];
const javascriptExpectedExamples: Array<{ where: string; code: string; expectedOutput: string }> = [];
const shellExamples: Array<{ where: string; code: string }> = [];
const fail = (where: string, message: string) => errors.push(`${where}: ${message}`);
const isMissingExecutable = (error: Error | null | undefined) =>
  Boolean(error && (error as NodeJS.ErrnoException).code === "ENOENT");
const nonEmpty = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const hasPersian = (value: string) => /[\u0600-\u06FF]/u.test(value);

function findComments(code: string, language: CodeLanguage): string[] {
  const patterns: Partial<Record<CodeLanguage, RegExp>> = {
    html: /<!--[\s\S]*?-->/g,
    css: /\/\*[\s\S]*?\*\//g,
    javascript: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    jsx: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    typescript: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    tsx: /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    python: /^\s*#.*$/gm,
    shell: /^\s*#.*$/gm,
    sql: /\/\*[\s\S]*?\*\/|--[^\n]*/g,
  };
  return [...code.matchAll(patterns[language] ?? /$^/g)].map((match) => match[0]);
}

function validateHtmlExample(code: string): string[] {
  const errors: string[] = [];
  const voidElements = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
  const optionalEndTags = new Set(["li", "dt", "dd", "p", "rt", "rp", "option", "optgroup", "thead", "tbody", "tfoot", "tr", "td", "th"]);
  const stack: string[] = [];
  const markup = code.replace(/<!--[\s\S]*?-->/g, " ");
  const tokens = markup.match(/<![^>]*>|<\/?[a-z][^>]*>/gi) ?? [];

  for (const token of tokens) {
    if (/^<!/i.test(token)) continue;
    const closing = /^<\//.test(token);
    const name = token.match(/^<\/?([a-z][a-z0-9-]*)/i)?.[1]?.toLowerCase();
    if (!name) continue;
    if (closing) {
      const lastIndex = stack.lastIndexOf(name);
      if (lastIndex === -1) {
        errors.push(`تگ بسته ${name} بدون تگ باز دیده شد.`);
        continue;
      }
      const intervening = stack.slice(lastIndex + 1);
      if (intervening.some((item) => !optionalEndTags.has(item))) {
        errors.push(`تگ ${name} پیش از بسته‌شدن فرزند باز دیگری بسته شده است.`);
      }
      stack.length = lastIndex;
      continue;
    }
    if (voidElements.has(name) || /\/\s*>$/.test(token)) continue;
    const selfClosingSibling = stack.at(-1) === name && optionalEndTags.has(name);
    if (selfClosingSibling) stack.pop();
    stack.push(name);
  }

  if (stack.length > 0) errors.push(`تگ‌های باز بسته نشده‌اند: ${stack.slice(-5).join(", ")}`);
  return errors;
}

function validateExample(example: LessonCodeExample, where: string) {
  if (!example || !nonEmpty(example.caption) || !nonEmpty(example.language) || !nonEmpty(example.code)) {
    fail(where, "مثال کد، زبان، عنوان یا متن کد خالی است.");
    return;
  }
  if (example.code.trim().length < 12 || /\bTODO\b|\bFIXME\b|placeholder|<YOUR_CODE_HERE>/i.test(example.code.replace(/\.todo\b/gi, ""))) {
    fail(where, "مثال کد کوتاه یا دارای placeholder است.");
  }
  const comments = findComments(example.code, example.language);
  if (!comments.some(hasPersian)) fail(where, `کامنت فارسی برای زبان ${example.language} پیدا نشد.`);

  if (["javascript", "typescript", "jsx", "tsx"].includes(example.language)) {
    const scriptKind = example.language === "jsx" ? ts.ScriptKind.JSX : example.language === "tsx" ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const source = ts.createSourceFile(`qa-example.${example.language}`, example.code, ts.ScriptTarget.Latest, true, scriptKind);
    const parseDiagnostics = (source as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics;
    for (const diagnostic of parseDiagnostics) {
      const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, " ");
      fail(where, `نحو مثال ${example.language} معتبر نیست: ${message}`);
    }
  }

  if (example.language === "html") {
    for (const issue of validateHtmlExample(example.code)) fail(where, `ساختار HTML ناقص است: ${issue}`);
  }
  if (example.language === "css") {
    try {
      postcss.parse(example.code);
    } catch (error) {
      fail(where, `نحو CSS معتبر نیست: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (example.language === "json") {
    try {
      JSON.parse(example.code);
    } catch (error) {
      fail(where, `JSON معتبر نیست: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (example.language === "python") {
    pythonExamples.push({ kind: "python", where, code: example.code, expectedOutput: example.expectedOutput });
  }
  if (example.language === "sql") sqlExamples.push({ kind: "sql", where, code: example.code });
  if (example.language === "shell") shellExamples.push({ where, code: example.code });
  if (example.language === "javascript" && example.expectedOutput !== undefined) {
    javascriptExpectedExamples.push({ where, code: example.code, expectedOutput: example.expectedOutput });
  }

  if (example.expectedOutput !== undefined && !nonEmpty(example.expectedOutput)) {
    fail(where, "خروجی ادعاشده خالی است.");
  }
}

function validateLesson(courseSlug: string, lesson: Lesson, index: number, lessons: Lesson[]) {
  const where = `${courseSlug}/${lesson.slug}`;
  for (const [field, value] of Object.entries({
    title: lesson.title,
    slug: lesson.slug,
    whyItMatters: lesson.whyItMatters,
    prerequisites: lesson.prerequisites,
    content: lesson.content,
    summary: lesson.summary,
    nextLessonHint: lesson.nextLessonHint,
    relatedLessonSlug: lesson.relatedLessonSlug,
  })) {
    if (!nonEmpty(value)) fail(where, `فیلد ضروری ${field} خالی است.`);
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(lesson.slug)) fail(where, "slug باید kebab-case لاتین باشد.");
  if (lesson.durationMinutes < 1) fail(where, "زمان مطالعه باید مثبت باشد.");
  if (lesson.order !== index + 1) fail(where, `ترتیب درس باید ${index + 1} باشد.`);
  const previousContentOwner = seenLessonContent.get(lesson.content.trim());
  if (previousContentOwner) fail(where, `متن آموزشی کاملاً تکراری با ${previousContentOwner} است.`);
  else seenLessonContent.set(lesson.content.trim(), where);

  validateExample(lesson.codeExample, `${where} · مثال ۱`);
  validateExample(lesson.secondCodeExample, `${where} · مثال ۲`);

  if (lesson.mistakes.length < 3) fail(where, "حداقل سه اشتباه رایج لازم است.");
  lesson.mistakes.forEach((mistake, mistakeIndex) => {
    if (![mistake.mistake, mistake.why, mistake.fix].every(nonEmpty)) {
      fail(where, `اشتباه رایج ${mistakeIndex + 1} ناقص است.`);
    }
  });
  if (lesson.keyPoints.length < 4 || lesson.keyPoints.some((point) => !nonEmpty(point))) {
    fail(where, "حداقل چهار نکته کلیدی غیرخالی لازم است.");
  }
  const exercises = exercisesOf(lesson);
  if (exercises.length !== 2) fail(where, "هر درس باید دقیقاً دو تمرین داشته باشد.");
  if (exercises[0]?.difficulty !== "easy" || exercises[1]?.difficulty !== "challenge") {
    fail(where, "ترتیب تمرین ساده و چالش ترکیبی درست نیست.");
  }
  exercises.forEach((exercise, exerciseIndex) => {
    if (![exercise.title, exercise.description, exercise.starterCode, exercise.expectedHint].every(nonEmpty)) {
      fail(where, `فیلد ضروری تمرین ${exerciseIndex + 1} خالی است.`);
    }
    if (exercise.steps.length < 2 || exercise.steps.some((step) => !nonEmpty(step))) {
      fail(where, `راهنمای مرحله‌ای تمرین ${exerciseIndex + 1} ناقص است.`);
    }
  });
  if (lesson.stuckHints.length < 2 || lesson.stuckHints.some((hint) => !nonEmpty(hint))) {
    fail(where, "راهنمای رفع اشکال خالی یا ناکافی است.");
  }

  const relatedCourse = lesson.relatedCourseSlug ?? courseSlug;
  const relatedLessons = getLessonsForCourse(relatedCourse);
  if (!relatedLessons) fail(where, `دوره مرتبط ${relatedCourse} وجود ندارد.`);
  else if (!relatedLessons.some((item) => item.slug === lesson.relatedLessonSlug)) {
    fail(where, `درس مرتبط ${relatedCourse}/${lesson.relatedLessonSlug} وجود ندارد.`);
  }

  const nextLesson = lessons[index + 1];
  if (index < lessons.length - 1 && !nextLesson) fail(where, "درس بعدی قابل resolve نیست.");
  if (index === lessons.length - 1 && nextLesson) fail(where, "آخرین درس نباید درس بعدی در همان دوره داشته باشد.");
  if (lesson.nextLessonHint.includes("/learn/") && !lesson.nextLessonHint.includes(nextLesson?.slug ?? "")) {
    fail(where, "نشانی درس بعدی در متن به درس بعدی این دوره اشاره نمی‌کند.");
  }
}

if (courses.length !== 10) fail("courses", `تعداد دوره‌ها باید ۱۰ باشد، نه ${courses.length}.`);
const expectedCoursePath = [
  "html-basics", "css-fundamentals", "js-intro", "react", "git-github",
  "typescript", "nodejs", "python", "sql", "algorithms",
];
if (courses.map((course) => course.slug).join(",") !== expectedCoursePath.join(",")) {
  fail("courses", "ترتیب مسیر یادگیری با زنجیره مصوب ۱۰ دوره هم‌خوان نیست.");
}
const courseSlugs = new Set<string>();
const allLessonSlugs = new Set<string>();
const globalLessonSlugs = new Set<string>();
const allExerciseSlugs = new Set<string>();
const seenLessonContent = new Map<string, string>();
let totalLessons = 0;

for (const course of courses) {
  if (courseSlugs.has(course.slug)) fail("courses", `slug دوره تکراری است: ${course.slug}`);
  courseSlugs.add(course.slug);
  const lessons = getLessonsForCourse(course.slug);
  const expected = expectedLessonCounts[course.slug];
  if (!lessons) {
    fail(course.slug, "محتوای درس‌ها به دوره وصل نشده است.");
    continue;
  }
  if (lessons.length !== expected) fail(course.slug, `تعداد درس ${lessons.length} است؛ هدف ${expected} است.`);
  if (course.lessonCount !== lessons.length) fail(course.slug, `lessonCount=${course.lessonCount} با تعداد واقعی ${lessons.length} نمی‌خواند.`);
  if (!course.finalProject || ![course.finalProject.title, course.finalProject.brief].every(nonEmpty)) {
    fail(course.slug, "پروژه پایانی ناقص است.");
  }
  if (course.finalProject.requirements.length < 3 || course.finalProject.deliverables.length < 1) {
    fail(course.slug, "الزامات یا موارد تحویلی پروژه پایانی ناقص است.");
  }
  if (course.runnerAvailability === "browser" && !["html-basics", "css-fundamentals", "js-intro"].includes(course.slug)) {
    fail(course.slug, "Runner مرورگر فقط برای HTML/CSS/JavaScript مجاز است.");
  }
  const expectedNextCourse = expectedCoursePath[course.order];
  if (course.nextCourseSlug !== expectedNextCourse) {
    fail(course.slug, `پیوند دوره بعدی باید ${expectedNextCourse ?? "خالی"} باشد.`);
  }
  if (course.nextCourseSlug && !courses.some((item) => item.slug === course.nextCourseSlug)) {
    fail(course.slug, `دوره بعدی ${course.nextCourseSlug} وجود ندارد.`);
  }
  for (const prerequisite of course.prerequisiteCourseSlugs) {
    const prerequisiteCourse = courses.find((item) => item.slug === prerequisite);
    if (!prerequisiteCourse) fail(course.slug, `پیش‌نیاز دوره ${prerequisite} وجود ندارد.`);
    else if (prerequisiteCourse.order >= course.order) fail(course.slug, `پیش‌نیاز ${prerequisite} نباید در ادامه مسیر قرار داشته باشد.`);
  }

  const lessonSlugs = new Set<string>();
  lessons.forEach((lesson, index) => {
    if (lessonSlugs.has(lesson.slug)) fail(course.slug, `slug درس تکراری است: ${lesson.slug}`);
    if (globalLessonSlugs.has(lesson.slug)) fail(course.slug, `slug درس در سطح کل محتوا تکراری است: ${lesson.slug}`);
    lessonSlugs.add(lesson.slug);
    globalLessonSlugs.add(lesson.slug);
    allLessonSlugs.add(`${course.slug}/${lesson.slug}`);
    validateLesson(course.slug, lesson, index, lessons);
  });
  totalLessons += lessons.length;
}

if (totalLessons !== 82) fail("lessons", `جمع درس‌ها باید ۸۲ باشد، نه ${totalLessons}.`);
for (const [courseSlug, required] of Object.entries(preservedLessonSlugs)) {
  const current = new Set((getLessonsForCourse(courseSlug) ?? []).map((lesson) => lesson.slug));
  for (const slug of required) if (!current.has(slug)) fail(courseSlug, `slug قدیمی برای پیشرفت ذخیره‌شده حفظ نشده است: ${slug}`);
}

for (const exercise of lessonExercises) {
  if (allExerciseSlugs.has(exercise.slug)) fail("exercises", `slug تمرین تکراری است: ${exercise.slug}`);
  allExerciseSlugs.add(exercise.slug);
  if (!allLessonSlugs.has(`${exercise.courseSlug}/${exercise.lessonSlug}`)) {
    fail(exercise.slug, "تمرین به درس نامعتبر متصل شده است.");
  }
  const lesson = getLessonsForCourse(exercise.courseSlug)?.find((item) => item.slug === exercise.lessonSlug);
  const exerciseIndex = lesson ? exercisesOf(lesson).findIndex((item) => item.title === exercise.title) : -1;
  if (!lesson || exerciseIndex < 0) {
    fail(exercise.slug, "تمرین در محتوای منبع پیدا نشد.");
  } else {
    const expectedSlug = exerciseSlugFor(exercise.courseSlug, exercise.lessonSlug, exerciseIndex);
    if (exercise.slug !== expectedSlug) fail(exercise.slug, `slug تمرین پایدار نیست؛ مقدار مورد انتظار ${expectedSlug} است.`);
  }
  if (exercise.runnerAvailable && !["html", "css", "javascript"].includes(exercise.language)) {
    fail(exercise.slug, `Runner برای زبان ${exercise.language} نباید فعال باشد.`);
  }
  if (!exercise.runnerAvailable && ["html", "css", "javascript"].includes(exercise.language) && ["html-basics", "css-fundamentals", "js-intro"].includes(exercise.courseSlug)) {
    fail(exercise.slug, "تمرین مرورگری HTML/CSS/JavaScript باید در Lab موجود باشد.");
  }
}
if (lessonExercises.length !== totalLessons * 2) {
  fail("exercises", `تعداد تمرین‌ها ${lessonExercises.length} است؛ باید ${totalLessons * 2} باشد.`);
}

function formatPreviewValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "undefined";
  try {
    const json = JSON.stringify(value);
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
}

for (const example of javascriptExpectedExamples) {
  const lines: string[] = [];
  try {
    vm.runInNewContext(
      example.code,
      { console: { log: (...values: unknown[]) => lines.push(values.map(formatPreviewValue).join(" ")) } },
      { timeout: 1_000 },
    );
    const actual = lines.join("\n");
    if (actual !== example.expectedOutput) {
      fail(example.where, `خروجی ثبت‌شده با اجرای ایزوله نمی‌خواند؛ دریافت شد: ${JSON.stringify(actual)}`);
    }
  } catch (error) {
    fail(example.where, `اجرای نمونه برای بررسی خروجی امن/موفق نبود: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const pythonSqlChecks = [...pythonExamples, ...sqlExamples];
if (pythonSqlChecks.length > 0) {
  const checker = [
    "import ast, contextlib, io, json, re, sqlite3, sys",
    "items = json.load(sys.stdin)",
    "results = []",
    "for item in items:",
    "    error = None",
    "    if item['kind'] == 'python':",
    "        try:",
    "            compiled = compile(item['code'], '<course-example>', 'exec')",
    "            if item.get('expectedOutput') is not None:",
    "                output = io.StringIO()",
    "                with contextlib.redirect_stdout(output):",
    "                    exec(compiled, {'__name__': '__main__'})",
    "                actual = output.getvalue()",
    "                if actual.endswith('\\n'):",
    "                    actual = actual[:-1]",
    "                if actual != item['expectedOutput']:",
    "                    error = 'expected output mismatch; expected ' + repr(item['expectedOutput']) + ', received ' + repr(actual)",
    "        except Exception as exc:",
    "            error = 'Python syntax/runtime check failed: ' + str(exc)",
    "    else:",
    "        connection = sqlite3.connect(':memory:')",
    "        try:",
    "            if not re.search(r'\\bCREATE\\s+TABLE\\b', item['code'], re.I):",
    "                connection.executescript('CREATE TABLE courses (id INTEGER PRIMARY KEY, slug TEXT, title TEXT, level TEXT, duration_minutes INTEGER); CREATE TABLE lessons (id INTEGER PRIMARY KEY, course_id INTEGER, slug TEXT, title TEXT, duration_minutes INTEGER, related_lesson_slug TEXT, order_index INTEGER);')",
    "            connection.executescript(item['code'])",
    "        except sqlite3.Error as exc:",
    "            error = 'SQLite SQL syntax/schema check failed: ' + str(exc)",
    "        finally:",
    "            connection.close()",
    "    if error:",
    "        results.append({'where': item['where'], 'error': error})",
    "print(json.dumps(results, ensure_ascii=False))",
  ].join("\n");
  const result = spawnSync("python3", ["-c", checker], {
    input: JSON.stringify(pythonSqlChecks),
    encoding: "utf8",
    timeout: 10_000,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (isMissingExecutable(result.error)) {
    warnings.push("Python/SQLite examples were not syntax-checked because python3 is not installed.");
  } else if (result.error) {
    fail("python/sql examples", `اجرای بررسی‌گر Python/SQLite ممکن نشد: ${result.error.message}`);
  } else if (result.status !== 0) {
    fail("python/sql examples", `بررسی‌گر Python/SQLite با کد ${result.status} متوقف شد: ${result.stderr.trim()}`);
  } else {
    try {
      const results = JSON.parse(result.stdout) as Array<{ where: string; error: string }>;
      for (const item of results) fail(item.where, item.error);
    } catch (error) {
      fail("python/sql examples", `خروجی بررسی‌گر قابل‌خواندن نیست: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

for (const example of shellExamples) {
  const result = spawnSync("bash", ["-n"], { input: example.code, encoding: "utf8", timeout: 2_000 });
  if (isMissingExecutable(result.error)) {
    warnings.push("Shell examples were not syntax-checked because bash is not installed.");
    break;
  }
  if (result.error) fail(example.where, `بررسی نحو shell ممکن نشد: ${result.error.message}`);
  else if (result.status !== 0) fail(example.where, `نحو shell معتبر نیست: ${result.stderr.trim()}`);
}

if (errors.length > 0) {
  console.error(`QA محتوا ناموفق بود (${errors.length} مورد):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`QA محتوا موفق بود: ${courses.length} دوره، ${totalLessons} درس، ${lessonExercises.length} تمرین؛ slugها، پیوندها، syntax مثال‌ها، خروجی‌های ادعاشده و فیلدهای ضروری بررسی شدند.`);
  for (const warning of new Set(warnings)) console.warn(`هشدار: ${warning}`);
}
