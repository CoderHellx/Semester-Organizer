// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { htmlToText, joinPdfItems, type PdfTextItem } from "./extract";
import { buildPrompt } from "./prompt";
import { parseDraft } from "./draft";

const item = (str: string, x: number, width: number, y = 700, hasEOL = false): PdfTextItem => ({ str, x, y, width, height: 10, hasEOL });

describe("PDF text joining", () => {
  it("glues pieces of one word/number back together", () => {
    // "September 1" + "7" drawn right next to each other must stay "17", not "1 7"
    expect(joinPdfItems([item("September 1", 0, 60), item("7", 60, 5), item("Octo", 80, 20), item("ber", 100, 15)])).toBe("September 17 October");
  });

  it("adds a space only where there is a visible gap", () => {
    expect(joinPdfItems([item("Week", 0, 25), item("1", 30, 5)])).toBe("Week 1");
  });

  it("starts a new line when the baseline moves or the piece ends a line", () => {
    expect(joinPdfItems([item("Line one", 0, 40, 700), item("Line two", 0, 40, 680)])).toBe("Line one\nLine two");
    expect(joinPdfItems([item("A", 0, 5, 700, true), item("B", 6, 5, 700)])).toBe("A\nB");
  });
});

describe("HTML to text", () => {
  it("keeps each table row on one line, so deadlines stay next to their lecture", () => {
    const html = `<table><tr><th>ses #</th><th>Topics</th><th>Key dates</th></tr>
      <tr><td><p>L3</p></td><td><p>Recursion</p></td><td><p>Problem set 1 due</p></td></tr></table>`;
    expect(htmlToText(html)).toBe("ses # | Topics | Key dates\nL3 | Recursion | Problem set 1 due");
  });

  it("keeps a list inside one big cell as separate lines (STARS weekly syllabus)", () => {
    const html = `<table><tr><td>Weekly Syllabus:</td><td><ul><li>Finite automata</li><li>Cntd</li><li>Regular expressions</li><li>Cntd</li></ul></td></tr></table>`;
    expect(htmlToText(html)).toBe("Weekly Syllabus:\nFinite automata\nCntd\nRegular expressions\nCntd");
  });

  it("drops site menus and uses the main content", () => {
    const html = `<body><nav>Home About Give now</nav><div>Sidebar junk</div><main><h1>Calendar</h1><p>${"Real syllabus text. ".repeat(20)}</p></main><footer>© site</footer></body>`;
    const text = htmlToText(html);
    expect(text).toContain("Calendar");
    expect(text).not.toMatch(/Give now|Sidebar junk|© site/);
  });
});

describe("prompt", () => {
  it("tells the AI which semester it is, so dates without a year can be resolved", () => {
    const p = buildPrompt("Exam 1: Oct 3", { semesterName: "2026 Fall", startDate: "2026-09-14" });
    expect(p).toContain('SEMESTER: "2026 Fall". Week 1 starts on 2026-09-14');
    expect(p).toContain("Exam 1: Oct 3");
  });
});

describe("tolerant parsing of AI answers", () => {
  it("accepts weights like '20%' and dates like 2025-9-5", () => {
    const r = parseDraft(JSON.stringify({ course: {}, topics: [{ title: "T" }], graded: [{ type: "midterm", title: "M", weight: "20%", date: "2025-9-5" }] }));
    expect(r.ok && r.draft.graded[0]).toMatchObject({ weight: 20, date: "2025-09-05" });
  });
});
