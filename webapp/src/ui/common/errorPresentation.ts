import type { AppErrorDetail } from "@/error/report";

const CAUSE_LABELS: Record<string, string> = {
  schemaMismatch: "响应结构不匹配",
  httpError: "HTTP 状态异常",
  httpStatus: "HTTP 状态异常",
  unexpectedBody: "响应内容异常",
  network: "网络连接失败",
  timeout: "请求超时",
  invalidJson: "响应非 JSON 格式",
  aborted: "请求已取消",
};

/** 将技术 cause 编码转译为清晰中文说明 */
export const causeLabelOf = (cause?: string): string | null => {
  if (cause === undefined || cause.trim() === "") {
    return null;
  }
  return CAUSE_LABELS[cause] ?? cause;
};

/** 生成准确的状态摘要, 避免 HTTP 200 结构校验失败时出现含糊表述 */
export const statusSummaryOf = (report: AppErrorDetail | null): string => {
  if (report === null) {
    return "无响应";
  }
  if (report.status === undefined) {
    return causeLabelOf(report.cause) ?? "未收到服务端响应";
  }
  if (report.status >= 200 && report.status < 300) {
    if (report.cause === "schemaMismatch") {
      return `HTTP ${report.status} · 结构校验未通过`;
    }
    if (report.cause === "invalidJson") {
      return `HTTP ${report.status} · JSON 解析失败`;
    }
    return `HTTP ${report.status} · 内容异常`;
  }
  if (report.status === 401 || report.status === 403) {
    return `HTTP ${report.status} · 登录凭据失效或无权限`;
  }
  if (report.status >= 500) {
    return `HTTP ${report.status} · 服务端异常`;
  }
  return `HTTP ${report.status}`;
};

/** 节点类型中文标签 */
export const targetKindLabelOf = (
  kind?: AppErrorDetail["targetKind"],
): string => {
  if (kind === "chapter") return "章节";
  if (kind === "textbook") return "教材";
  if (kind === "course") return "课程";
  return "节点";
};

/** 格式化错误发生时间 */
export const formatErrorTime = (time: Date): string => {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`;
};
