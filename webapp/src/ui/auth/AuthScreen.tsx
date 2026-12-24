import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconBrandGithub,
  IconCheck,
  IconDeviceDesktop,
  IconHierarchy2,
  IconLock,
  IconLogin,
  IconShieldCheck,
  IconSparkles,
  IconUserPlus,
} from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { accountKeyOf } from "@/schema/domain/config";
import type { UserConfig } from "@/schema/domain/config";
import {
  allSites,
  DEFAULT_SITE_REF,
  findSite,
  siteHost,
  type Site,
} from "@/schema/domain/site";
import { useConfigStore } from "@/state/configStore";
import { usePorts } from "@/ui/app/ports";
import { navigate } from "@/ui/app/routes";
import { AnimatedNumber } from "@/ui/common/AnimatedNumber";
import { Avatar } from "@/ui/common/Avatar";
import { Button } from "@/ui/common/Button";
import { ConfirmDialog } from "@/ui/common/Dialog";
import { PasswordField, TextField } from "@/ui/common/Field";
import { Brand, LogoMark } from "@/ui/common/Logo";
import { ServerManager } from "@/ui/common/ServerManager";
import { ServerSelect } from "@/ui/common/ServerSelect";
import { useToast } from "@/ui/common/toast";
import { ThemeSegmented } from "@/ui/theme/ThemeToggle";
import { addAccountWithLogin, restoreSession } from "@/usecases/signIn";
import { isDgutSite, resolveUsernameValidation } from "./authValidation";

export interface AuthScreenProps {
  mode: "login" | "add";
  onBack?: () => void;
  restoreError?: string | null;
}

const REPOSITORY_URL = "https://github.com/ChinoKou/UCourseAuto";

const siteNameOf = (ref: string, sites: ReadonlyArray<Site>): string =>
  sites.find((site) => site.ref === ref)?.name ?? "站点已移除";

interface PreviewTask {
  id: string;
  name: string;
  activeTag: string;
}

const PREVIEW_TASKS: ReadonlyArray<PreviewTask> = [
  { id: "t1", name: "1.1 冯·诺依曼架构演进", activeTag: "视频心跳" },
  { id: "t2", name: "1.2 存储层次与高速缓存", activeTag: "随堂作答" },
  { id: "t3", name: "2.1 进程管理与调度模型", activeTag: "文档学习" },
];

interface PreviewStage {
  percent: number;
  doneCount: number;
  activeIndex: number | null;
  statusLabel: string;
  logTitle: string;
  logDetail: string;
  completed: boolean;
}

const PREVIEW_STAGES: ReadonlyArray<PreviewStage> = [
  {
    percent: 34,
    doneCount: 0,
    activeIndex: 0,
    statusLabel: "运行中 34%",
    logTitle: "正在上报 1.1 节视频心跳",
    logDetail: "防休眠已开启 · 实时同步进度",
    completed: false,
  },
  {
    percent: 68,
    doneCount: 1,
    activeIndex: 1,
    statusLabel: "运行中 68%",
    logTitle: "自动提交 1.2 节随堂测验",
    logDetail: "1.1 节已完成 · 已匹配参考答案",
    completed: false,
  },
  {
    percent: 92,
    doneCount: 2,
    activeIndex: 2,
    statusLabel: "运行中 92%",
    logTitle: "推进 2.1 节文档阅读记录",
    logDetail: "1.2 节测验通过 · 即将全部完成",
    completed: false,
  },
  {
    percent: 100,
    doneCount: 3,
    activeIndex: null,
    statusLabel: "本轮完成 100%",
    logTitle: "3 个小节全部同步完成",
    logDetail: "本地与平台学习状态均已写回",
    completed: true,
  },
];

/** 动态演进的微缩工作台演示器: 桌面端三栏完整预览，移动端切换为紧凑双区完整保留进度环、律动条与逐行推进动效 */
function WorkspaceLiveShowcase() {
  const mobileGradId = useId();
  const desktopGradId = useId();
  const prefersReducedMotion = useReducedMotion() === true;
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setStageIdx((cur) => (cur + 1) % PREVIEW_STAGES.length);
    }, 2400);
    return () => {
      window.clearInterval(timer);
    };
  }, [prefersReducedMotion]);

  const activeStageIdx = prefersReducedMotion ? 1 : stageIdx;
  const stage = PREVIEW_STAGES[activeStageIdx];
  const ringRadius = 22;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - stage.percent / 100);

  const renderRing = (gradientId: string) => (
    <div className={`uc-preview-ring ${stage.completed ? "is-done" : ""}`}>
      {!stage.completed && <span className="uc-preview-ring__radar" />}
      <svg width={56} height={56} viewBox="0 0 56 56" className="uc-preview-ring__svg">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={stage.completed ? "var(--success)" : "var(--accent)"} />
            <stop offset="100%" stopColor={stage.completed ? "var(--success)" : "var(--info)"} />
          </linearGradient>
        </defs>
        <circle
          cx={28}
          cy={28}
          r={ringRadius}
          fill="none"
          stroke="var(--surface-muted)"
          strokeWidth={4}
        />
        <motion.circle
          cx={28}
          cy={28}
          r={ringRadius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={ringCirc}
          initial={false}
          animate={{ strokeDashoffset: ringOffset }}
          transition={{ type: "spring", stiffness: 150, damping: 22 }}
          transform="rotate(-90 28 28)"
        />
      </svg>
      <span className="uc-preview-ring__val uc-mono">
        <AnimatedNumber value={stage.percent} />
        <small>%</small>
      </span>
    </div>
  );

  return (
    <motion.div
      className={`uc-auth-preview ${stage.completed ? "is-done" : ""}`}
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    >
      <div className="uc-auth-preview__glow" />

      <div className="uc-auth-preview__bar">
        <span className="uc-auth-preview__dots">
          <i />
          <i />
          <i />
        </span>
        <span className="uc-auth-preview__url uc-mono">UCourseAuto · 工作空间</span>
        <span className={`uc-auth-preview__live ${stage.completed ? "is-done" : ""}`}>
          <i />
          <span>{stage.statusLabel}</span>
        </span>
      </div>

      {/* 移动端紧凑实时观测条: 完整保留进度环、均衡器与滚动活动日志 */}
      <div className="uc-auth-preview__mobile-hud">
        {renderRing(mobileGradId)}
        <div className="uc-auth-preview__mobile-log">
          <div className="uc-auth-preview__hud-head">
            <span className={`uc-preview-eq ${stage.completed ? "is-done" : ""}`}>
              <i />
              <i />
              <i />
            </span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.strong
                key={activeStageIdx}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.22 }}
              >
                {stage.logTitle}
              </motion.strong>
            </AnimatePresence>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={`sub-${activeStageIdx}`}
              className="uc-auth-preview__hud-sub"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {stage.logDetail}
            </motion.span>
          </AnimatePresence>
          <div className="uc-auth-preview__track">
            <motion.span
              animate={{ scaleX: stage.percent / 100 }}
              transition={{ type: "spring", stiffness: 150, damping: 24 }}
              className={stage.completed ? "is-done" : ""}
            />
          </div>
        </div>
      </div>

      <div className="uc-auth-preview__grid">
        <aside className="uc-auth-preview__side">
          <div className="uc-auth-preview__nav is-active">
            <span>全部课件</span>
            <em className="uc-mono">{stage.percent}%</em>
          </div>
          <div className="uc-auth-preview__nav">
            <span>计算机体系架构</span>
            <em className="uc-mono">{stage.completed ? "100%" : "80%"}</em>
          </div>
          <div className="uc-auth-preview__nav">
            <span>算法与数据结构</span>
            <em className="uc-mono">{activeStageIdx >= 2 ? "90%" : "45%"}</em>
          </div>
        </aside>

        <div className="uc-auth-preview__tree">
          {PREVIEW_TASKS.map((task, idx) => {
            const isDone = idx < stage.doneCount;
            const isCurrent = idx === stage.activeIndex;
            return (
              <motion.div
                key={task.id}
                layout
                className={`uc-auth-preview__row ${
                  isCurrent ? "is-current" : isDone ? "is-done" : ""
                }`}
              >
                <span
                  className={`uc-auth-preview__chk ${
                    isDone ? "is-done" : isCurrent ? "is-live" : ""
                  }`}
                >
                  <IconCheck size={9} stroke={3} />
                </span>
                <span className="uc-auth-preview__name">{task.name}</span>
                <span
                  className={`uc-auth-preview__tag ${
                    isDone ? "is-done" : isCurrent ? "is-live" : ""
                  }`}
                >
                  {isDone ? "已完成" : isCurrent ? task.activeTag : "待完成"}
                </span>
              </motion.div>
            );
          })}
        </div>

        <div className="uc-auth-preview__panel">
          <div className="uc-auth-preview__meter-row">
            {renderRing(desktopGradId)}
            <div className="uc-auth-preview__meter-meta">
              <span>执行进度</span>
              <strong className="uc-mono">{stage.doneCount}/3 节</strong>
            </div>
          </div>

          <div className="uc-auth-preview__track">
            <motion.span
              animate={{ scaleX: stage.percent / 100 }}
              transition={{ type: "spring", stiffness: 150, damping: 24 }}
              className={stage.completed ? "is-done" : ""}
            />
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`desk-log-${activeStageIdx}`}
              className="uc-auth-preview__desk-log"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.22 }}
            >
              <span className={`uc-preview-eq ${stage.completed ? "is-done" : ""}`}>
                <i />
                <i />
                <i />
              </span>
              <div>
                <strong>{stage.logTitle}</strong>
                <span>{stage.logDetail}</span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

/** 分屏欢迎与账号登录界面: 流动极光舞台、双端完整动态演进演示与沉浸登录面板 */
export function AuthScreen({ mode, onBack, restoreError }: AuthScreenProps) {
  const users = useConfigStore((state) => state.config.users);
  const activeAccountKey = useConfigStore((state) => state.config.active_user);
  const customSites = useConfigStore((state) => state.config.custom_sites);
  const addAccount = useConfigStore((state) => state.addAccount);
  const updateAccount = useConfigStore((state) => state.updateAccount);
  const switchUser = useConfigStore((state) => state.switchUser);
  const saveIdentity = useConfigStore((state) => state.saveIdentity);
  const ports = usePorts();
  const toast = useToast();

  const sites = useMemo(() => allSites(customSites), [customSites]);
  const activeUser = users.find(
    (user) => accountKeyOf(user.site, user.username) === activeAccountKey,
  );
  const initialRef =
    mode === "add"
      ? DEFAULT_SITE_REF
      : (activeUser?.site ?? users[0]?.site ?? DEFAULT_SITE_REF);

  const [tab, setTab] = useState<"accounts" | "login">(
    mode === "login" && users.length > 0 ? "accounts" : "login",
  );
  const [siteRef, setSiteRef] = useState<string>(initialRef);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState({ username: false, password: false });
  const [submitting, setSubmitting] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [managerOpen, setManagerOpen] = useState(false);
  const [overwriteOpen, setOverwriteOpen] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    document.title = mode === "add" ? "添加账号 · UCourseAuto" : "登录 · UCourseAuto";
  }, [mode]);

  const selectedSiteRef = sites.some((site) => site.ref === siteRef)
    ? siteRef
    : (sites.find((site) => site.ref === DEFAULT_SITE_REF)?.ref ?? sites[0].ref);
  const selectedSite = sites.find((site) => site.ref === selectedSiteRef);
  const isDgut = isDgutSite(selectedSite);

  const { error: usernameError, warning: usernameWarning } =
    resolveUsernameValidation(username, touched.username, isDgut);
  const passwordError =
    touched.password && password.length === 0 ? "请输入密码" : null;
  const busy = submitting || switching !== null;
  const usernamePlaceholder = isDgut
    ? "例如 dgut2099xxxxx"
    : "优学院 账号或用户名";

  const loginAndSave = async (overwrite: boolean): Promise<void> => {
    const site = sites.find((item) => item.ref === selectedSiteRef);
    if (site === undefined) {
      setError("请选择一个站点");
      return;
    }
    const trimmedName = username.trim();
    setSubmitting(true);
    setError(null);
    try {
      const result = await addAccountWithLogin(ports.signIn, site, trimmedName, password);
      if (!mountedRef.current) {
        return;
      }
      if (result.status === "failed") {
        setError(result.error.message);
        return;
      }
      const accountKey = accountKeyOf(result.data.siteRef, result.data.username);
      const existing = useConfigStore
        .getState()
        .config.users.some(
          (user) => accountKeyOf(user.site, user.username) === accountKey,
        );
      let written = true;
      if (existing && !overwrite) {
        written =
          updateAccount(accountKey, {
            siteRef: result.data.siteRef,
            password: result.data.password,
            token: result.data.token,
          }) && switchUser(accountKey);
      } else {
        written = addAccount({
          siteRef: result.data.siteRef,
          username: result.data.username,
          password: result.data.password,
          token: result.data.token,
          activate: true,
          overwrite: existing,
        });
      }
      if (!written) {
        setError("账号没有写入，请刷新页面后重试。");
        return;
      }
      saveIdentity(accountKey, result.data.identity);
      toast.push({ title: `欢迎回来，${result.data.identity.name}`, tone: "success" });
      navigate("dashboard");
      onBack?.();
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
        setOverwriteOpen(false);
      }
    }
  };

  const handleLogin = async (): Promise<void> => {
    setTouched({ username: true, password: true });
    if (busy || username.trim().length === 0 || password.length === 0) {
      return;
    }
    const site = sites.find((item) => item.ref === selectedSiteRef);
    if (site === undefined) {
      setError("请选择一个站点");
      return;
    }
    if (mode === "add") {
      const accountKey = accountKeyOf(site.ref, username.trim());
      const existing = users.some(
        (user) => accountKeyOf(user.site, user.username) === accountKey,
      );
      if (existing) {
        setError(null);
        setOverwriteOpen(true);
        return;
      }
    }
    await loginAndSave(false);
  };

  const handleSwitch = async (user: UserConfig): Promise<void> => {
    if (busy) {
      return;
    }
    const accountKey = accountKeyOf(user.site, user.username);
    const site = findSite(user.site, customSites);
    if (site === null) {
      setError("这个账号的站点已被移除，请使用账号密码重新登录。");
      return;
    }
    setSwitching(accountKey);
    setError(null);
    try {
      const result = await restoreSession(ports.signIn, user, site);
      if (!mountedRef.current) {
        return;
      }
      if (result.status === "failed") {
        setError(result.error.message);
        return;
      }
      const stillExists = useConfigStore
        .getState()
        .config.users.some(
          (item) => accountKeyOf(item.site, item.username) === accountKey,
        );
      if (!stillExists) {
        setError("这个账号已不存在，请重新登录。");
        return;
      }
      if (!switchUser(accountKey)) {
        setError("账号切换没有完成，请刷新页面后重试。");
        return;
      }
      saveIdentity(accountKey, result.data.identity);
      toast.push({ title: `已切换到 ${user.username}`, tone: "success" });
      navigate("dashboard");
      onBack?.();
    } finally {
      if (mountedRef.current) {
        setSwitching(null);
      }
    }
  };

  const isAdd = mode === "add";

  const formContent = (
    <div className="uc-auth-box">
      {isAdd && onBack !== undefined && (
        <button
          type="button"
          className="uc-auth__back"
          disabled={busy}
          onClick={onBack}
        >
          <IconArrowLeft size={15} />
          <span>返回工作台</span>
        </button>
      )}

      <header className="uc-auth__header">
        {isAdd && (
          <div className="uc-auth__brand-icon">
            <LogoMark size={38} />
          </div>
        )}
        <h2 className="uc-auth__title">
          {isAdd ? "添加账号" : tab === "accounts" ? "选择已保存账号" : "登录 优学院 平台"}
        </h2>
        <p className="uc-auth__desc">
          {isAdd
            ? "输入账号凭据以保存至当前浏览器"
            : tab === "accounts"
              ? "选择本地保存的账号直接进入工作空间"
              : "选择对应站点并输入平台账号与密码"}
        </p>
      </header>

      {restoreError !== undefined && restoreError !== null && (
        <div className="uc-alert uc-alert--warning" role="alert">
          <IconAlertTriangle size={16} />
          <span>自动登录没有完成：{restoreError}</span>
        </div>
      )}

      {error !== null && (
        <div className="uc-alert uc-alert--danger" role="alert">
          <IconAlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {users.length > 0 && !isAdd && (
        <div className="uc-auth-tabs" role="tablist" aria-label="登录方式">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "accounts"}
            className={tab === "accounts" ? "is-active" : ""}
            disabled={busy}
            onClick={() => {
              setTab("accounts");
              setError(null);
            }}
          >
            {tab === "accounts" && (
              <motion.span
                layoutId="uc-auth-tab-pill"
                className="uc-auth-tabs__pill"
                transition={{ type: "spring", stiffness: 520, damping: 36 }}
              />
            )}
            <span className="uc-auth-tabs__label">已保存账号 ({users.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "login"}
            className={tab === "login" ? "is-active" : ""}
            disabled={busy}
            onClick={() => {
              setTab("login");
              setError(null);
            }}
          >
            {tab === "login" && (
              <motion.span
                layoutId="uc-auth-tab-pill"
                className="uc-auth-tabs__pill"
                transition={{ type: "spring", stiffness: 520, damping: 36 }}
              />
            )}
            <span className="uc-auth-tabs__label">账号密码登录</span>
          </button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {tab === "accounts" && !isAdd ? (
          <motion.div
            key="tab-accounts"
            className="uc-auth-accounts"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {users.map((user) => {
              const accountKey = accountKeyOf(user.site, user.username);
              const site = findSite(user.site, customSites);
              const isActive = accountKey === activeAccountKey;
              return (
                <button
                  type="button"
                  key={accountKey}
                  className={`uc-account-card ${isActive ? "is-active" : ""}`}
                  disabled={busy}
                  onClick={() => {
                    void handleSwitch(user);
                  }}
                >
                  <Avatar name={user.name || user.username} url={user.headimage} size={38} />
                  <span className="uc-account-card__text">
                    <span className="uc-account-card__name">
                      {user.name !== "" ? user.name : user.username}
                      {isActive && <span className="uc-badge uc-badge--success">当前</span>}
                    </span>
                    <span className="uc-account-card__meta">
                      <span>{siteNameOf(user.site, sites)}</span>
                      {site !== null && <span className="uc-mono">{siteHost(site)}</span>}
                    </span>
                  </span>
                  {switching === accountKey ? (
                    <span className="uc-spinner" aria-label="正在登录" />
                  ) : (
                    <IconArrowRight size={16} className="uc-account-card__arrow" />
                  )}
                </button>
              );
            })}
            <Button
              variant="secondary"
              block
              icon={<IconUserPlus size={15} />}
              disabled={busy}
              onClick={() => {
                setTab("login");
                setError(null);
              }}
            >
              使用其他账号登录
            </Button>
          </motion.div>
        ) : (
          <motion.form
            key="tab-login"
            className="uc-auth-form"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={(event) => {
              event.preventDefault();
              void handleLogin();
            }}
          >
            <div className="uc-field">
              <div className="uc-field__head">
                <span className="uc-field__label">登录站点</span>
              </div>
              <ServerSelect
                value={selectedSiteRef}
                onChange={setSiteRef}
                sites={sites}
                onManage={() => {
                  setManagerOpen(true);
                }}
                disabled={busy}
              />
            </div>

            <TextField
              label="用户名"
              placeholder={usernamePlaceholder}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              error={usernameError}
              warning={usernameWarning}
              disabled={busy}
              onChange={(event) => {
                setUsername(event.currentTarget.value);
              }}
              onBlur={() => {
                setTouched((current) => ({ ...current, username: true }));
              }}
            />
            <PasswordField
              label="密码"
              placeholder="请输入账号密码"
              autoComplete="current-password"
              value={password}
              error={passwordError}
              disabled={busy}
              onChange={(event) => {
                setPassword(event.currentTarget.value);
              }}
              onBlur={() => {
                setTouched((current) => ({ ...current, password: true }));
              }}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              block
              className="uc-launch-btn"
              loading={submitting}
              icon={<IconLogin size={17} />}
            >
              {isAdd ? "添加并登录" : "进入工作台"}
            </Button>

            {users.length > 0 && !isAdd && (
              <button
                type="button"
                className="uc-auth__switch-link"
                disabled={busy}
                onClick={() => {
                  setTab("accounts");
                  setError(null);
                }}
              >
                返回已保存账号列表
              </button>
            )}
          </motion.form>
        )}
      </AnimatePresence>

      <footer className="uc-auth__privacy">
        <IconLock size={13} />
        <span>凭据与课件数据仅留存于当前浏览器 localStorage，不经过第三方服务器</span>
      </footer>
    </div>
  );

  return (
    <div className={`uc-auth ${isAdd ? "uc-auth--modal-mode" : "uc-auth--split"}`}>
      {isAdd ? (
        <motion.div
          className="uc-auth__add-card"
          initial={{ opacity: 0, y: 12, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          {formContent}
        </motion.div>
      ) : (
        <>
          {/* 品牌与动态演示展示区 */}
          <section className="uc-auth-showcase">
            <div className="uc-auth-aurora" aria-hidden="true">
              <span className="uc-auth-aurora__orb uc-auth-aurora__orb--a" />
              <span className="uc-auth-aurora__orb uc-auth-aurora__orb--b" />
            </div>

            <header className="uc-auth-showcase__top">
              <Brand />
            </header>

            <div className="uc-auth-showcase__body">
              <motion.span
                className="uc-auth-showcase__kicker"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              >
                <IconSparkles size={13} />
                <span>纯静态网页客户端 · 浏览器直连 · 开源</span>
              </motion.span>

              <motion.h1
                className="uc-auth-showcase__title"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              >
                优学院 <em>自动化学习工作台</em>
              </motion.h1>

              <motion.p
                className="uc-auth-showcase__lead"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
              >
                无需本地环境，由浏览器直连平台接口，集中管理五层课件结构并自动推进视频观看、随堂测验与文档学习。
              </motion.p>

              <WorkspaceLiveShowcase />

              <motion.ul
                className="uc-auth-bento"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <li>
                  <span className="uc-auth-bento__icon">
                    <IconDeviceDesktop size={16} />
                  </span>
                  <div className="uc-auth-bento__copy">
                    <strong>纯前端直连</strong>
                    <span>请求直达平台，数据留在本地</span>
                  </div>
                </li>
                <li>
                  <span className="uc-auth-bento__icon">
                    <IconHierarchy2 size={16} />
                  </span>
                  <div className="uc-auth-bento__copy">
                    <strong>五层课件树</strong>
                    <span>搜索筛选勾选，增量同步状态</span>
                  </div>
                </li>
                <li>
                  <span className="uc-auth-bento__icon">
                    <IconShieldCheck size={16} />
                  </span>
                  <div className="uc-auth-bento__copy">
                    <strong>安全可观测</strong>
                    <span>防休眠守护，检查点随时停止</span>
                  </div>
                </li>
              </motion.ul>
            </div>

            <footer className="uc-auth-showcase__foot">
              <span>支持 优学院 主站、东莞理工学院与自定义私有部署站点</span>
            </footer>
          </section>

          {/* 登录操作区 */}
          <section className="uc-auth-panel">
            <div className="uc-auth-panel__ambient" aria-hidden="true" />
            <div className="uc-auth-panel__top">
              <div className="uc-auth-panel__mobile-brand">
                <Brand />
              </div>
              <a
                className="uc-auth-showcase__gh"
                href={REPOSITORY_URL}
                target="_blank"
                rel="noreferrer"
              >
                <IconBrandGithub size={15} />
                <span>GitHub</span>
              </a>
              <ThemeSegmented layoutScope="auth" />
            </div>

            <motion.div
              className="uc-auth-panel__center"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            >
              {formContent}
            </motion.div>
          </section>
        </>
      )}

      <ServerManager
        open={managerOpen}
        onClose={() => {
          setManagerOpen(false);
        }}
        onSaved={(ref) => {
          setSiteRef(ref);
        }}
        onDeleted={(ref) => {
          if (ref === selectedSiteRef) {
            setSiteRef(sites[0].ref);
          }
        }}
      />

      <ConfirmDialog
        open={overwriteOpen}
        onClose={() => {
          setOverwriteOpen(false);
        }}
        onConfirm={() => {
          void loginAndSave(true);
        }}
        title="覆盖已有账号？"
        danger
        busy={submitting}
        confirmText="覆盖并登录"
      >
        这个站点上已经保存了同名账号。继续会清空该账号原有的课件树，并替换为本次登录的凭据。
      </ConfirmDialog>
    </div>
  );
}
