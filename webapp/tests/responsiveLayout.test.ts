/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STYLES_DIR = fileURLToPath(new URL("../src/styles", import.meta.url));

describe("响应式布局样式校验", () => {
  it("workspace.css 定义桌面端三栏工作空间与 1024px 以下移动端停靠条切换", () => {
    const css = readFileSync(join(STYLES_DIR, "shell/workspace.css"), "utf-8");
    expect(css).toContain("grid-template-columns: var(--sidebar-width) minmax(0, 1fr) var(--inspector-width)");
    expect(css).toContain("@media (max-width: 1024px)");
    expect(css).toContain(".uc-mobile-bar");
    expect(css).toContain(".uc-mobile-dock");
    expect(css).toContain(".uc-left-drawer");
    expect(css).toContain(".uc-bottom-sheet");
  });

  it("courseware-pane.css 为窄屏收纳筛选面板并保留底部上下文操作条", () => {
    const css = readFileSync(
      join(STYLES_DIR, "features/workspace/courseware-pane.css"),
      "utf-8",
    );
    expect(css).toContain(".uc-pane__filter-toggle");
    expect(css).toContain(".uc-pane__mobile-filters");
    expect(css).toContain(".uc-context-bar");
    expect(css).toContain("@media (max-width: 1024px)");
  });

  it("tokens.css 为深浅主题提供中性灰阶表面与高对比主按钮色板", () => {
    const css = readFileSync(join(STYLES_DIR, "tokens.css"), "utf-8");
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("--accent-ink: #ffffff");
    expect(css).toContain("@media (max-width: 600px)");
  });

  it("tree.css 使用连续引导线并在移动端调整缩进与触控行高", () => {
    const css = readFileSync(join(STYLES_DIR, "controls/tree.css"), "utf-8");
    expect(css).toContain("repeating-linear-gradient");
    expect(css).toContain("background-size: calc(var(--depth) * var(--indent-step)) 100%");
    expect(css).toContain("@media (max-width: 760px)");
    expect(css).toContain("min-height: 44px");
  });

  it("wizard.css 在桌面端采用自适应多列选课网格并在窄屏启用内联观测与短按钮文案", () => {
    const css = readFileSync(join(STYLES_DIR, "features/library/wizard.css"), "utf-8");
    expect(css).toContain(".uc-import-grid");
    expect(css).toContain("repeat(auto-fill, minmax(280px, 1fr))");
    expect(css).toContain(".uc-import-sync-stage__mobile-inspector");
    expect(css).toContain("@media (max-width: 1024px)");
    expect(css).toContain(".uc-btn-text--short");
  });

  it("auth.css 在桌面端采用分屏布局并在移动端优先呈现登录操作区", () => {
    const css = readFileSync(join(STYLES_DIR, "features/auth/auth.css"), "utf-8");
    expect(css).toContain(".uc-auth--split");
    expect(css).toContain("@media (max-width: 960px)");
    expect(css).toMatch(/\.uc-auth-panel\s*\{[^}]*order:\s*1/);
  });
});
