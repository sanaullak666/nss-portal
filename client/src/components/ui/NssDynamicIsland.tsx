"use client";

import { useEffect } from "react";
import { Bell, CalendarDays, ChevronDown, QrCode, ShieldCheck, WifiOff, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Component as DynamicIsland,
  DynamicContainer,
  DynamicDescription,
  DynamicDiv,
  DynamicIslandProvider,
  DynamicTitle,
  useDynamicIslandSize,
} from "@/components/ui/dynamic-island";

export interface NssIslandNotification {
  id: number | string;
  title: string;
  body: string;
  url?: string;
}

export interface NssDynamicIslandProps {
  role?: "admin" | "coordinator" | "volunteer" | string;
  roleLabel?: string;
  unitNumber?: string | null;
  unreadCount?: number;
  isOnline?: boolean;
  latestNotification?: NssIslandNotification | null;
  onOpenNotification?: (n: NssIslandNotification) => void;
  onNavigate?: (path: string) => void;
}

function NssIslandInner({
  role = "volunteer",
  roleLabel = "Volunteer",
  unitNumber = null,
  unreadCount = 0,
  isOnline = true,
  latestNotification = null,
  onOpenNotification,
  onNavigate,
}: NssDynamicIslandProps) {
  const { state, setSize } = useDynamicIslandSize();
  const expanded = state.size === "medium";

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSize("compactLong");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded, setSize]);

  const primaryAction =
    role === "volunteer"
      ? { label: "QR Check-In", path: "/volunteer/checkin", Icon: QrCode }
      : role === "coordinator"
        ? { label: "Unit Events", path: "/coordinator/events", Icon: CalendarDays }
        : { label: "Events", path: "/admin/events", Icon: CalendarDays };

  const secondaryAction =
    role === "volunteer"
      ? { label: "Events", path: "/volunteer/events" }
      : role === "coordinator"
        ? { label: "Attendance", path: "/coordinator/attendance-report" }
        : { label: "OD Review", path: "/admin/od" };

  return (
    <DynamicIsland id="nss-dynamic-island">
      {!expanded ? (
        <DynamicContainer className="flex h-full w-full items-center justify-between px-4">
          <button
            type="button"
            onClick={() => setSize("medium")}
            className="flex h-full w-full items-center justify-between gap-2 text-left text-white cursor-pointer focus:outline-none"
            aria-label="Expand NSS Live Status Island"
          >
            <div className="flex items-center gap-2 min-w-0">
              {!isOnline ? (
                <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
              ) : unreadCount > 0 ? (
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
                </span>
              ) : (
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
              )}
              <span className="text-xs font-semibold tracking-tight truncate">
                {!isOnline
                  ? "Offline Mode"
                  : unreadCount > 0
                    ? `${unreadCount} Unread Alert${unreadCount === 1 ? "" : "s"}`
                    : `${roleLabel} · Live`}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-white/70 shrink-0">
              {unitNumber || "NSS PU"}
              <ChevronDown className="h-3.5 w-3.5" />
            </span>
          </button>
        </DynamicContainer>
      ) : (
        <DynamicContainer className="flex h-full w-full flex-col justify-between px-4 py-3.5 text-left text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-4 w-4 text-red-400 shrink-0" />
              <Badge
                variant="secondary"
                className="bg-white/15 text-white hover:bg-white/20 border-transparent text-[10px] font-mono"
              >
                {roleLabel}
                {unitNumber ? ` · ${unitNumber}` : ""}
              </Badge>
            </div>
            <button
              type="button"
              onClick={() => setSize("compactLong")}
              aria-label="Collapse Live Status Island"
              className="grid h-7 w-7 place-items-center rounded-full bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="my-1 min-w-0">
            {latestNotification ? (
              <>
                <DynamicTitle className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-white truncate">
                  <Bell className="h-3.5 w-3.5 text-red-400 shrink-0" />
                  <span className="truncate">{latestNotification.title}</span>
                </DynamicTitle>
                <DynamicDescription className="mt-1 text-xs text-white/70 line-clamp-2 leading-relaxed">
                  {latestNotification.body}
                </DynamicDescription>
              </>
            ) : (
              <>
                <DynamicTitle className="text-sm font-bold tracking-tight text-white">
                  Pondicherry University NSS
                </DynamicTitle>
                <DynamicDescription className="mt-1 text-xs text-white/70 leading-relaxed">
                  {isOnline
                    ? "Portal synced and ready. Jump straight to live attendance or unit operations."
                    : "You are offline. Reconnect to sync attendance and push notifications."}
                </DynamicDescription>
              </>
            )}
          </div>

          <DynamicDiv className="flex items-center gap-2 pt-1">
            {latestNotification ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onOpenNotification?.(latestNotification);
                  setSize("compactLong");
                }}
                className="flex-1 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs h-8 cursor-pointer"
              >
                Open Alert
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onNavigate?.(primaryAction.path);
                  setSize("compactLong");
                }}
                className="flex-1 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs h-8 cursor-pointer"
              >
                <primaryAction.Icon className="mr-1.5 h-3.5 w-3.5" />
                {primaryAction.label}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                onNavigate?.(secondaryAction.path);
                setSize("compactLong");
              }}
              className="rounded-full bg-white/15 hover:bg-white/25 text-white text-xs h-8 border-0 cursor-pointer"
            >
              {secondaryAction.label}
            </Button>
          </DynamicDiv>
        </DynamicContainer>
      )}
    </DynamicIsland>
  );
}

export default function NssDynamicIsland(props: NssDynamicIslandProps) {
  return (
    <div className="flex justify-center py-0.5">
      <DynamicIslandProvider initialSize="compactLong">
        <NssIslandInner {...props} />
      </DynamicIslandProvider>
    </div>
  );
}
