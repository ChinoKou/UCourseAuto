import { IconAlertTriangle } from "@tabler/icons-react";
import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { accountKeyOf } from "@/schema/domain/config";
import { findSite } from "@/schema/domain/site";
import { selectActiveUser, useConfigStore } from "@/state/configStore";
import { restoreSession } from "@/usecases/signIn";
import { AppShell } from "@/ui/app/AppShell";
import { BootScreen, type BootPhase } from "@/ui/app/BootScreen";
import { usePorts } from "@/ui/app/ports";
import { endSessionForRestore } from "@/ui/app/restoreState";
import { AuthScreen } from "@/ui/auth/AuthScreen";
import { Button } from "@/ui/common/Button";
import { useToast } from "@/ui/common/toast";

/** 最小展示时长(毫秒): 避免极快本地缓存下启动屏闪一下，慢网时按实际资源与会话等待 */
const MIN_BOOT_SETTLE_MS = 520;
const MOUNT_TIME = Date.now();

/** 应用根: 资源加载、会话恢复与启动屏平稳衔接至主工作空间 */
export function AppRoot() {
  const loadError = useConfigStore((state) => state.loadError);
  const activeUser = useConfigStore(selectActiveUser);
  const resetConfig = useConfigStore((state) => state.resetConfig);
  const toast = useToast();
  const ports = usePorts();

  const [bootDone, setBootDone] = useState(false);
  const [progress, setProgress] = useState(28);
  const [phase, setPhase] = useState<BootPhase>("assets");
  const [label, setLabel] = useState("正在加载应用资源…");
  const [fontsReady, setFontsReady] = useState(false);
  const [restoreDone, setRestoreDone] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreBlocked, setRestoreBlocked] = useState(false);
  const [addingAccount, setAddingAccount] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    void document.fonts.ready.then(() => {
      setFontsReady(true);
      setProgress((cur) => Math.max(cur, 58));
    });
  }, []);

  useEffect(() => {
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;

    const run = async (): Promise<void> => {
      await Promise.resolve();
      setPhase("session");
      setProgress((cur) => Math.max(cur, 64));

      const { config } = useConfigStore.getState();
      const initialAccountKey = config.active_user;
      const user = config.users.find(
        (item) => accountKeyOf(item.site, item.username) === initialAccountKey,
      );
      if (user === undefined) {
        if (initialAccountKey !== "") {
          const cleared = useConfigStore.getState().logout();
          if (!cleared) {
            setRestoreBlocked(true);
            setRestoreError(
              "本地配置已在其他标签页更新，失效的登录状态没有清理，请刷新页面后重试。",
            );
          }
        }
        setPhase("ready");
        setProgress(100);
        setLabel("准备就绪");
        setRestoreDone(true);
        return;
      }

      const site = findSite(user.site, config.custom_sites);
      if (site === null) {
        const failure = endSessionForRestore(
          () => useConfigStore.getState().logout(),
          "账号使用的站点已经不存在",
        );
        setRestoreBlocked(failure.blocked);
        setRestoreError(failure.message);
        setPhase("ready");
        setProgress(100);
        setLabel(failure.label);
        setRestoreDone(true);
        return;
      }

      setProgress(78);
      setLabel(`正在验证 ${user.username} 的登录状态…`);

      const result = await restoreSession(ports.signIn, user, site);
      // 恢复期间若其他标签页已切换或清理活跃账号，放弃本轮旧账号结算
      if (useConfigStore.getState().config.active_user !== initialAccountKey) {
        setPhase("ready");
        setProgress(100);
        setLabel("准备就绪");
        setRestoreDone(true);
        return;
      }
      if (result.status === "success") {
        const accountKey = accountKeyOf(result.data.siteRef, result.data.username);
        const written = useConfigStore.getState().saveCredential({
          siteRef: result.data.siteRef,
          username: result.data.username,
          password: result.data.password,
          token: result.data.token,
          activate: false,
        });
        if (!written) {
          setRestoreBlocked(true);
          setRestoreError("会话已恢复，但凭据没有写入，请刷新页面后重试。");
          setPhase("ready");
          setProgress(100);
          setLabel("需要刷新页面");
          setRestoreDone(true);
          return;
        }
        if (useConfigStore.getState().config.active_user === initialAccountKey) {
          useConfigStore.getState().saveIdentity(accountKey, result.data.identity);
        }
        setPhase("ready");
        setProgress(100);
        setLabel("准备就绪");
      } else {
        const failure = endSessionForRestore(
          () => useConfigStore.getState().logout(),
          `会话恢复失败：${result.error.message}`,
        );
        setRestoreBlocked(failure.blocked);
        setRestoreError(failure.message);
        setPhase("ready");
        setProgress(100);
        setLabel(failure.label);
      }
      setRestoreDone(true);
    };

    void run();
  }, [ports.signIn]);

  const resourcesReady = fontsReady && restoreDone;

  useEffect(() => {
    if (!resourcesReady || bootDone) {
      return undefined;
    }
    const elapsed = Date.now() - MOUNT_TIME;
    const delay = Math.max(120, MIN_BOOT_SETTLE_MS - elapsed);
    const timer = window.setTimeout(() => {
      setBootDone(true);
    }, delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [resourcesReady, bootDone]);

  useEffect(() => {
    if (restoreDone && restoreError !== null && !restoreBlocked) {
      toast.push({
        title: "自动登录没有完成",
        description: restoreError,
        tone: "warning",
      });
    }
  }, [restoreDone, restoreError, restoreBlocked, toast]);

  return (
    <>
      <AnimatePresence>
        {!bootDone && (
          <BootScreen
            key="boot"
            progress={resourcesReady ? 100 : progress}
            phase={resourcesReady ? "ready" : phase}
            label={resourcesReady ? "准备就绪" : label}
          />
        )}
      </AnimatePresence>

      {bootDone && loadError !== null && (
        <div className="uc-config-error-banner" role="alert">
          <div className="uc-config-error-banner__inner">
            <span className="uc-config-error-banner__icon" aria-hidden="true">
              <IconAlertTriangle size={16} />
            </span>
            <div className="uc-config-error-banner__text">
              <strong>{loadError.title}</strong>
              <p>{loadError.message}</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                resetConfig();
                toast.push({
                  title: "已重置本地配置为默认版本",
                  tone: "success",
                });
              }}
            >
              重置本地配置
            </Button>
          </div>
        </div>
      )}

      {bootDone && restoreBlocked && (
        <div className="uc-blocked-page">
          <section className="uc-blocked-card">
            <span className="uc-blocked-card__icon">
              <IconAlertTriangle size={28} />
            </span>
            <h2>需要刷新页面</h2>
            <p>{restoreError ?? "本地登录状态已在其他标签页更新。"}</p>
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                window.location.reload();
              }}
            >
              刷新页面
            </Button>
          </section>
        </div>
      )}

      {bootDone &&
        !restoreBlocked &&
        (activeUser === null ? (
          <AuthScreen mode="login" restoreError={restoreError} />
        ) : addingAccount ? (
          <AuthScreen
            mode="add"
            onBack={() => {
              setAddingAccount(false);
            }}
          />
        ) : (
          <AppShell
            key={accountKeyOf(activeUser.site, activeUser.username)}
            onAddAccount={() => {
              setAddingAccount(true);
            }}
          />
        ))}
    </>
  );
}
