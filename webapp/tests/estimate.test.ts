import { describe, expect, it } from "vitest";

import {
  classifyPage,
  estimateRunQueue,
  formatDurationCompact,
  formatDurationRange,
} from "@/logic/courseware/estimate";
import type { StudyTime } from "@/schema/domain/config";
import type { ModelCourse } from "@/schema/domain/course";
import {
  secondsToSliderPos,
  sliderPosToSeconds,
  stepCooldownSeconds,
} from "@/ui/run/cooldownScale";

const STUDY_TIME: StudyTime = {
  question: { min: 180, max: 360 },
  document: { min: 120, max: 240 },
  content: { min: 60, max: 120 },
};

const SAMPLE_COURSES: ModelCourse[] = [
  {
    course_id: 1,
    course_name: "测试课程",
    class_id: 10,
    class_user_id: 100,
    textbooks: [
      {
        textbook_id: 11,
        textbook_name: "测试教材",
        status: 1,
        limit: 0,
        chapters: [
          {
            chapter_id: 101,
            chapter_name: "第一章",
            sections: [
              {
                section_id: 1001,
                section_name: "第一节",
                pages: [
                  {
                    page_id: 1,
                    page_relation_id: 1,
                    page_name: "视频页",
                    page_content_type: 6,
                    is_complete: false,
                    elements: [{ kind: "video", video_id: 501, video_length: 300 }],
                  },
                  {
                    page_id: 2,
                    page_relation_id: 2,
                    page_name: "测验页",
                    page_content_type: 7,
                    is_complete: false,
                    elements: [
                      {
                        kind: "question",
                        questions: [
                          {
                            question_id: 601,
                            question_score: 10,
                            question_content: "题干",
                            question_answer_list: ["A"],
                          },
                        ],
                      },
                    ],
                  },
                  {
                    page_id: 3,
                    page_relation_id: 3,
                    page_name: "文档页",
                    page_content_type: 5,
                    is_complete: true,
                    elements: [{ kind: "document" }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];

describe("队列构成与耗时预估", () => {
  it("准确统计视频、题目、文档数量与上报时长区间", () => {
    const estimate = estimateRunQueue(
      SAMPLE_COURSES,
      new Set([1, 2, 3]),
      STUDY_TIME,
      1.5,
      false,
    );
    expect(estimate.courseCount).toBe(1);
    expect(estimate.sectionCount).toBe(1);
    expect(estimate.totalPages).toBe(3);
    expect(estimate.incompletePages).toBe(2);
    expect(estimate.completedPages).toBe(1);
    expect(estimate.videoPages).toBe(1);
    expect(estimate.questionPages).toBe(1);
    expect(estimate.documentPages).toBe(1);
    expect(estimate.reportedMinSeconds).toBe(300 + 180 + 120);
    expect(estimate.reportedMaxSeconds).toBe(300 + 360 + 240);
    expect(estimate.estimatedRunSeconds).toBeGreaterThan(0);
  });

  it("未选中页面时各项计数与预计秒数为 0", () => {
    const estimate = estimateRunQueue(
      SAMPLE_COURSES,
      new Set(),
      STUDY_TIME,
      1.5,
      false,
    );
    expect(estimate.totalPages).toBe(0);
    expect(estimate.estimatedRunSeconds).toBe(0);
  });

  it("紧凑格式化秒、分、小时时长与区间", () => {
    expect(formatDurationCompact(45)).toBe("45 秒");
    expect(formatDurationCompact(120)).toBe("2 分钟");
    expect(formatDurationCompact(135)).toBe("2 分 15 秒");
    expect(formatDurationCompact(3660)).toBe("1 小时 1 分");
    expect(formatDurationRange(10080, 20160)).toBe("2.8 – 5.6 小时");
    expect(formatDurationRange(180, 360)).toBe("3 – 6 分钟");
    expect(formatDurationRange(0, 60)).toBe("0 秒 – 1 分钟");
    expect(formatDurationRange(10, 80)).toBe("10 秒 – 1 分 20 秒");
    expect(formatDurationRange(45, 45)).toBe("45 秒");
  });

  it("按协议真实规则区分文档、纯文本、多元素累计与 3600 秒上限，并剔除不可上报页", () => {
    const courses: ModelCourse[] = [
      {
        course_id: 2,
        course_name: "复杂页面课程",
        class_id: 20,
        class_user_id: 200,
        textbooks: [
          {
            textbook_id: 21,
            textbook_name: "复杂教材",
            status: 1,
            limit: 0,
            chapters: [
              {
                chapter_id: 201,
                chapter_name: "第一章",
                sections: [
                  {
                    section_id: 2001,
                    section_name: "混合节",
                    pages: [
                      {
                        page_id: 11,
                        page_relation_id: 11,
                        page_name: "纯文本双元素",
                        page_content_type: 5,
                        is_complete: false,
                        elements: [{ kind: "content" }, { kind: "content" }],
                      },
                      {
                        page_id: 12,
                        page_relation_id: 12,
                        page_name: "超大文档页",
                        page_content_type: 5,
                        is_complete: false,
                        elements: Array.from({ length: 40 }, () => ({ kind: "document" as const })),
                      },
                      {
                        page_id: 13,
                        page_relation_id: 13,
                        page_name: "空元素非上报页",
                        page_content_type: 5,
                        is_complete: false,
                        elements: [],
                      },
                    ],
                  },
                  {
                    section_id: 2002,
                    section_name: "仅不可上报节",
                    pages: [
                      {
                        page_id: 14,
                        page_relation_id: 14,
                        page_name: "未知类型页",
                        page_content_type: 99,
                        is_complete: false,
                        elements: [],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ];

    const pages = courses[0].textbooks[0].chapters[0].sections[0].pages;
    expect(classifyPage(pages[0])).toBe("content");
    expect(classifyPage(pages[1])).toBe("document");
    expect(classifyPage(courses[0].textbooks[0].chapters[0].sections[1].pages[0])).toBe("other");

    const estimate = estimateRunQueue(
      courses,
      new Set([11, 12, 13, 14]),
      STUDY_TIME,
      1,
      false,
    );
    expect(estimate.sectionCount).toBe(1);
    expect(estimate.totalPages).toBe(4);
    expect(estimate.documentPages).toBe(3);
    expect(estimate.otherPages).toBe(1);
    // 11: 2 * [60, 120] = [120, 240]; 12: min(3600, 40 * [120, 240]) = [3600, 3600]; 13/14 不可上报记 0
    expect(estimate.reportedMinSeconds).toBe(120 + 3600);
    expect(estimate.reportedMaxSeconds).toBe(240 + 3600);
  });
});

describe("非线性节间冷却滑块映射", () => {
  it("关键刻度点在往返转换中精确对应", () => {
    for (const sec of [0, 0.5, 1, 2, 5, 10]) {
      const pos = secondsToSliderPos(sec);
      expect(sliderPosToSeconds(pos)).toBe(sec);
    }
  });

  it("0.5 秒到 2 秒高频区间占用充裕的轨道宽度", () => {
    expect(secondsToSliderPos(0.5)).toBe(20);
    expect(secondsToSliderPos(2)).toBe(60);
  });

  it("键盘方向键步进在全区间单调推进并跨越 2 秒分段边界", () => {
    let cur = 0;
    const upSteps: number[] = [];
    for (let i = 0; i < 40; i += 1) {
      const next = stepCooldownSeconds(cur, 1);
      if (next === cur) break;
      expect(next).toBeGreaterThan(cur);
      upSteps.push(next);
      cur = next;
    }
    expect(cur).toBe(10);
    expect(upSteps).toContain(0.1);
    expect(upSteps).toContain(2);
    expect(upSteps).toContain(2.5);

    const downSteps: number[] = [];
    for (let i = 0; i < 40; i += 1) {
      const next = stepCooldownSeconds(cur, -1);
      if (next === cur) break;
      expect(next).toBeLessThan(cur);
      downSteps.push(next);
      cur = next;
    }
    expect(cur).toBe(0);
    expect(downSteps).toContain(2);
    expect(downSteps).toContain(1.9);
  });
});
