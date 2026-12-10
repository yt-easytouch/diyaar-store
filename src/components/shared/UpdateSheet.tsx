import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { PluginListenerHandle } from "@capacitor/core";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { ArrowRight, Download, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { APP_CONFIG } from "@/app-config";
import { platform } from "@/lib/native";
import type { NativeUpdate, OtaUpdate } from "@/hooks/useAppUpdater";

const STALL_TIMEOUT_MS = 45_000;

/** Bottom sheet over everything, login included. `locked` hides the dismiss paths. */
function Shell({ open, locked, onDismiss, children }: { open: boolean; locked: boolean; onDismiss: () => void; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[200] flex items-end justify-center" role="dialog" aria-modal="true" aria-label="App update">
          <motion.div
            className="absolute inset-0 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !locked && onDismiss()}
          />
          <motion.div
            className="relative w-full max-w-[520px] rounded-t-[28px] bg-white px-6 pb-[calc(1.75rem+env(safe-area-inset-bottom))] pt-7 shadow-2xl dark:bg-[#1c1c1e]"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 340 }}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function Header({ title, text, versionName, versionCode }: { title: string; text: string; versionName: string; versionCode: number }) {
  return (
    <div className="flex flex-col items-center text-center">
      <h2 className="mb-1.5 text-[22px] font-bold tracking-tight text-[#1c1c1e] dark:text-white">{title}</h2>
      <p className="px-4 text-[15px] leading-snug text-black/55 dark:text-white/60">{text}</p>
      <div className="relative mt-6 flex w-full items-center justify-between rounded-[22px] bg-[#f4f6f6] p-5 dark:bg-white/[0.06]">
        <Version label="Current" name={APP_CONFIG.versionName} code={APP_CONFIG.versionCode} />
        <span className="absolute left-1/2 top-1/2 z-10 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-white bg-primary/10 dark:border-[#1c1c1e]">
          <ArrowRight className="h-4 w-4 text-primary" />
        </span>
        <Version label="New" name={versionName} code={versionCode} highlight />
      </div>
    </div>
  );
}

function Version({ label, name, code, highlight }: { label: string; name: string; code: number; highlight?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center">
      <span className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-black/45 dark:text-white/50">{label}</span>
      <span className={highlight ? "text-[22px] font-bold leading-none text-primary" : "text-[22px] font-bold leading-none text-[#1c1c1e] dark:text-white"}>v{name}</span>
      <span className={highlight ? "mt-1.5 text-[13px] text-primary/70" : "mt-1.5 text-[13px] text-black/45 dark:text-white/50"}>Build {code}</span>
    </div>
  );
}

const PRIMARY_BUTTON =
  "flex h-[54px] w-full items-center justify-center rounded-full bg-primary text-[16px] font-semibold text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-70 disabled:active:scale-100";
const SKIP_BUTTON = "w-full py-2 text-center text-[15px] font-medium text-black/50 active:opacity-60 dark:text-white/55";

/** A live update: downloads the new web bundle and restarts into it. */
export function OtaUpdateSheet({ update }: { update: OtaUpdate }) {
  const { versionName, versionCode, downloadLink, checksum, mandatory } = update;
  const [open, setOpen] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!updating) return;
    let listener: PluginListenerHandle | undefined;
    CapacitorUpdater.addListener("download", (info) => setProgress(Math.round(info.percent))).then((l) => {
      listener = l;
    });
    return () => {
      listener?.remove();
    };
  }, [updating]);

  const install = async () => {
    try {
      setUpdating(true);
      setFailed(false);

      let stallTimer: number | undefined;
      const stalled = new Promise<never>((_, reject) => {
        stallTimer = window.setTimeout(() => reject(new Error("Download stalled")), STALL_TIMEOUT_MS);
      });
      const bundle = await Promise.race([
        CapacitorUpdater.download({ url: downloadLink, version: String(versionCode), checksum }),
        stalled,
      ]).finally(() => window.clearTimeout(stallTimer));

      // next() stages the bundle so backgrounding the app also applies it; reload()
      // then applies it right away. set() would do both but skips the staging, so a
      // failed reload would leave nothing queued.
      await CapacitorUpdater.next({ id: bundle.id });
      setRestarting(true);
      await new Promise((resolve) => setTimeout(resolve, 600));
      await CapacitorUpdater.reload();
    } catch (error) {
      console.error("Update failed:", error);
      toast.error("The download didn't finish", { description: "Check your connection and try again." });
      setFailed(true);
      setRestarting(false);
      setUpdating(false);
      setProgress(null);
    }
  };

  // A required update installs by itself.
  useEffect(() => {
    if (mandatory) install();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mandatory]);

  return (
    <Shell open={open} locked={mandatory || updating} onDismiss={() => setOpen(false)}>
      <Header
        title={mandatory ? "Update required" : "New update available"}
        text={mandatory ? "This update is required to keep using the app" : "A newer version is ready to download"}
        versionName={versionName}
        versionCode={versionCode}
      />
      <div className="mx-auto mt-6 flex w-full max-w-[400px] flex-col gap-3">
        <button type="button" onClick={install} disabled={updating} className={PRIMARY_BUTTON}>
          {updating ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              {restarting ? "Restarting…" : progress !== null ? `Downloading ${progress}%` : "Updating…"}
            </>
          ) : (
            <>
              <Download className="mr-2 h-[18px] w-[18px]" />
              {failed ? "Try again" : "Download & update"}
            </>
          )}
        </button>
        {!updating && !mandatory && (
          <button type="button" onClick={() => setOpen(false)} className={SKIP_BUTTON}>
            Skip for now
          </button>
        )}
      </div>
    </Shell>
  );
}

/** The update needs a new binary, which a live update cannot carry: send the user to the store. */
export function StoreUpdateSheet({ update }: { update: NativeUpdate }) {
  const { versionName, versionCode, storeUrl, storeWebUrl, mandatory } = update;
  const [open, setOpen] = useState(true);
  const storeName = platform === "ios" ? "App Store" : "Play Store";

  const openStore = () => {
    // market:// and itms-apps:// hand off to the store app; fall back to the https listing.
    const target = storeUrl || storeWebUrl;
    try {
      if (!window.open(target, "_blank")) window.location.href = target;
    } catch {
      window.location.href = storeWebUrl || target;
    }
  };

  return (
    <Shell open={open} locked={mandatory} onDismiss={() => setOpen(false)}>
      <Header
        title="Update required"
        text={`This update includes changes that must be installed from the ${storeName}`}
        versionName={versionName}
        versionCode={versionCode}
      />
      <div className="mx-auto mt-6 flex w-full max-w-[400px] flex-col gap-3">
        <button type="button" onClick={openStore} className={PRIMARY_BUTTON}>
          <ExternalLink className="mr-2 h-[18px] w-[18px]" />
          Open {storeName}
        </button>
        {!mandatory && (
          <button type="button" onClick={() => setOpen(false)} className={SKIP_BUTTON}>
            Skip for now
          </button>
        )}
      </div>
    </Shell>
  );
}
