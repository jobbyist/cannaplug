import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Download, MonitorDown, Share, SquarePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminInstallMode } from "@/lib/pwa/admin-pwa";
import type { PushState, useStaffPush } from "./useStaffPush";

type Install = {
  mode: AdminInstallMode;
  available: AdminInstallMode;
  install: () => Promise<"installed" | "dismissed" | "steps">;
  snooze: () => void;
};

/** Share → Add to Home Screen (iPhone / iPad) or File → Add to Dock (Safari on a Mac). */
export function InstallSteps({
  mode,
  open,
  onClose,
}: {
  mode: AdminInstallMode;
  open: boolean;
  onClose: () => void;
}) {
  const mac = mode === "mac-safari";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Install CannaPlug Admin</DialogTitle>
          <DialogDescription>
            {mac
              ? "Add the admin to your Dock so it opens in its own window."
              : "Add the admin to your Home Screen. It opens full screen and can send you staff alerts."}
          </DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-3 text-sm">
          {mac ? (
            <>
              <li>
                1. In Safari&apos;s menu bar, choose <b>File</b>.
              </li>
              <li>
                2. Choose <b>Add to Dock…</b>, then <b>Add</b>.
              </li>
            </>
          ) : (
            <>
              <li className="flex items-center gap-2">
                <Share size={18} className="shrink-0 text-primary" aria-hidden />
                <span>
                  1. Tap <b>Share</b> (the square with an arrow) in the toolbar.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <SquarePlus size={18} className="shrink-0 text-primary" aria-hidden />
                <span>
                  2. Scroll down and choose <b>Add to Home Screen</b>.
                </span>
              </li>
              <li>
                3. Tap <b>Add</b>, then open <b>CP Admin</b> from your Home Screen and sign in.
              </li>
            </>
          )}
        </ol>
        <Button className="mt-2 w-full" onClick={onClose}>
          Got it
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** The custom install card: bottom-right on desktop, above the bottom bar on a phone. */
export function AdminInstallPrompt({ pwa }: { pwa: Install }) {
  const [steps, setSteps] = useState(false);
  const [gone, setGone] = useState(false);
  // Let the admin settle first: the card arrives a few seconds in, never on top of the first look.
  const [due, setDue] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDue(true), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!pwa.mode || gone || !due)
    return <InstallSteps mode={pwa.available} open={steps} onClose={() => setSteps(false)} />;
  const phone = pwa.mode === "ios";
  return (
    <>
      <aside
        aria-label="Install the staff app"
        className="fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[45] mx-auto max-w-md rounded-2xl border border-border bg-card p-4 shadow-xl lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-96"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            {phone ? <Download size={20} aria-hidden /> : <MonitorDown size={20} aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Install CannaPlug Admin</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Open the till in one tap and get order and stock alerts on this device.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            className="-m-2 grid h-11 w-11 place-items-center text-muted-foreground"
            onClick={() => {
              pwa.snooze();
              setGone(true);
            }}
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            className="h-11 flex-1"
            onClick={async () => {
              const r = await pwa.install();
              if (r === "steps") setSteps(true);
              else setGone(true);
            }}
          >
            Install
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => {
              pwa.snooze();
              setGone(true);
            }}
          >
            Not now
          </Button>
        </div>
      </aside>
      <InstallSteps mode={pwa.mode} open={steps} onClose={() => setSteps(false)} />
    </>
  );
}

/** "Install app" for the menu: always there while the admin can still be installed, no snooze. */
export function InstallAppButton({ pwa, className }: { pwa: Install; className?: string }) {
  const [steps, setSteps] = useState(false);
  if (!pwa.available) return null;
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={async () => {
          if ((await pwa.install()) === "steps") setSteps(true);
        }}
      >
        <Download size={16} aria-hidden /> Install app
      </button>
      <InstallSteps mode={pwa.available} open={steps} onClose={() => setSteps(false)} />
    </>
  );
}

const COPY: Record<PushState, { title: string; body: string }> = {
  loading: { title: "Staff alerts", body: "Checking this device…" },
  on: {
    title: "Alerts are on for this device",
    body: "You'll get new orders, ID checks, low stock and team notices here, even when the admin is closed.",
  },
  off: {
    title: "Get alerts on this device",
    body: "New orders, ID checks, low stock and team notices, even when the admin is closed.",
  },
  denied: {
    title: "Notifications are blocked",
    body: "Allow notifications for this site in your browser's settings, then come back here.",
  },
  "ios-install-first": {
    title: "Install the app to get alerts",
    body: "On iPhone and iPad, alerts work only in the admin added to your Home Screen.",
  },
  unsupported: {
    title: "Alerts are not available here",
    body: "This browser cannot show web notifications. Use Chrome, Edge or Safari.",
  },
  "not-configured": {
    title: "Alerts are not set up yet",
    body: "Push keys still need to be added to the server. Ask the site administrator.",
  },
};

/** Turn staff push on / off for this device (used on Home and in Settings). */
export function PushCard({
  push,
  pwa,
  compact = false,
}: {
  push: ReturnType<typeof useStaffPush>;
  pwa: Install;
  compact?: boolean;
}) {
  const [steps, setSteps] = useState(false);
  const c = COPY[push.state];
  if (compact && (push.state === "on" || push.state === "loading" || push.state === "unsupported"))
    return null;
  const Icon = push.state === "on" ? BellRing : push.state === "denied" ? BellOff : Bell;
  return (
    <section
      aria-label="Staff alerts on this device"
      className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4"
    >
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
          push.state === "on" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
        }`}
      >
        <Icon size={20} aria-hidden />
      </span>
      <div className="min-w-[12rem] flex-1">
        <p className="font-semibold">{c.title}</p>
        <p className="text-sm text-muted-foreground">{c.body}</p>
        {push.error && <p className="mt-1 text-sm text-destructive">{push.error}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {push.state === "off" && (
          <Button className="h-11" disabled={push.busy} onClick={() => void push.turnOn()}>
            Turn on alerts
          </Button>
        )}
        {push.state === "on" && (
          <>
            <Button
              variant="outline"
              className="h-11"
              disabled={push.busy}
              onClick={() => void push.test()}
            >
              Send a test
            </Button>
            <Button
              variant="ghost"
              className="h-11"
              disabled={push.busy}
              onClick={() => void push.turnOff()}
            >
              Turn off
            </Button>
          </>
        )}
        {push.state === "ios-install-first" && pwa.available && (
          <Button className="h-11" onClick={() => setSteps(true)}>
            How to install
          </Button>
        )}
      </div>
      <InstallSteps mode={pwa.available} open={steps} onClose={() => setSteps(false)} />
    </section>
  );
}
