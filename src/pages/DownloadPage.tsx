import { useEffect, useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Facebook } from "lucide-react";
import Check from "@/components/ui/cut-icons/check";
import Link2 from "@/components/ui/cut-icons/link";

import ArrowLeft from "@/components/ui/cut-icons/back";
import Download from "@/components/ui/cut-icons/download";
import Send from "@/components/ui/cut-icons/send";

import { NebulaParticlesBg } from "@/components/ui/nebula-particles-bg";
import { SEOHead } from "@/components/SEOHead";
import {
  DESKTOP_PLATFORMS,
  DEVICE_PLATFORMS,
  type DevicePlatform,
  desktopAppMarker,
  detectPlatform,
  platformFromParam,
} from "@/lib/device-platform";
import {
  ANDROID_APK_URL,
  ANDROID_RELEASE_API,
  APP_STORE_URL,
  DESKTOP_FILES,
  DESKTOP_RELEASE_API,
  GOOGLE_PLAY_URL,
  desktopDownloadUrl,
} from "@/lib/desktop-app";
import { cn } from "@/lib/utils";
import { TV_APP_PAGE } from "@/lib/tv-app";
import { TV_APP_COPY } from "@/lib/tv-app-copy";
import riftnWordmark from "@/assets/riftn-wordmark-flat-white.png";

const SITE = "https://riftn.com";

/**
 * riftn.com/download (and the older riftn.com/apk): one page for every way to
 * get Riftn. It leads with the file for the device it is opened on (Windows
 * .exe, Mac .dmg, Linux AppImage, Android APK, iPhone App Store) and the pill
 * at the top switches to any other device. `?for=<device>` opens a given
 * device directly; the old `?for=desktop` means "this computer".
 */

// The page used to carry hardcoded version/size/date constants for when the
// GitHub lookup below fails. It fails routinely (unauthenticated GitHub allows
// 60 calls an hour per IP), so those constants were shown to real visitors and
// went stale while the button kept serving the newest build. Nothing here may
// assert a version that was not read from GitHub: the page remembers the last
// release THIS browser looked up, and shows no version at all otherwise.
const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

interface ReleaseInfo {
  version: string;
  /** Size per asset file name, already formatted ("6 MB"). */
  sizes: Record<string, string>;
  /** Human-readable, for the meta line. */
  date?: string;
  /** The same day as `date`, in ISO form, for the structured data. */
  iso?: string;
}

const RELEASES = {
  android: { api: ANDROID_RELEASE_API, cacheKey: "dehub-apk-release-v2" },
  desktop: { api: DESKTOP_RELEASE_API, cacheKey: "riftn-desktop-release" },
} as const;
type ReleaseKind = keyof typeof RELEASES;

function readCachedRelease(kind: ReleaseKind): ReleaseInfo | null {
  try {
    const raw = localStorage.getItem(RELEASES[kind].cacheKey);
    if (!raw) return null;
    const c = JSON.parse(raw) as Record<string, unknown>;
    if (typeof c.version !== "string" || !c.version) return null;
    if (typeof c.cachedAt !== "number" || Date.now() - c.cachedAt > CACHE_MAX_AGE_MS) return null;
    const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
    const sizes: Record<string, string> = {};
    if (c.sizes && typeof c.sizes === "object") {
      for (const [k, v] of Object.entries(c.sizes as Record<string, unknown>)) {
        if (typeof v === "string") sizes[k] = v;
      }
    }
    return { version: c.version, sizes, date: str(c.date), iso: str(c.iso) };
  } catch {
    return null;
  }
}

function cacheRelease(kind: ReleaseKind, info: ReleaseInfo): void {
  try {
    localStorage.setItem(RELEASES[kind].cacheKey, JSON.stringify({ ...info, cachedAt: Date.now() }));
  } catch {
    /* private mode or a full quota: the lookup just won't be remembered */
  }
}

function formatSize(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024 / 1024))} MB`;
}

/** Pinned to UTC so one release never reads as two days either side of midnight. */
function formatDate(iso: string): string | undefined {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** Reads version, sizes and date off the newest release, and remembers them. */
function useRelease(kind: ReleaseKind, enabled: boolean): ReleaseInfo | null {
  const [release, setRelease] = useState<ReleaseInfo | null>(() => readCachedRelease(kind));
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch(RELEASES[kind].api, { headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        const tag = typeof data?.tag_name === "string" ? data.tag_name.trim() : "";
        if (cancelled || !tag) return;
        const sizes: Record<string, string> = {};
        for (const a of (data.assets ?? []) as { name?: string; size?: number }[]) {
          if (a.name && a.size) sizes[a.name] = formatSize(a.size);
        }
        const fresh: ReleaseInfo = {
          version: tag.replace(/^desktop-/i, "").replace(/^v/i, ""),
          sizes,
          // `published_at` is when the release went public; `created_at` only
          // tracks the tag, which can predate the upload by days.
          date: data.published_at ? formatDate(String(data.published_at)) : undefined,
          iso: data.published_at ? String(data.published_at).slice(0, 10) : undefined,
        };
        setRelease(fresh);
        cacheRelease(kind, fresh);
      })
      .catch(() => {
        /* Rate limited, offline or no release yet. The buttons are unaffected:
           `releases/latest/download` resolves server-side. */
      });
    return () => {
      cancelled = true;
    };
  }, [kind, enabled]);
  return release;
}

/** Small brand marks for the device pill. lucide has no OS logos. */
function PlatformMark({ platform, className }: { platform: DevicePlatform; className?: string }) {
  const common = { viewBox: "0 0 24 24", "aria-hidden": true, className: cn("h-3.5 w-3.5 shrink-0 fill-current", className) };
  switch (platform) {
    case "windows":
      return (
        <svg {...common}>
          <path d="M3 5.1 10.4 4v7.1H3V5.1Zm0 13.8 7.4 1.1v-7H3v5.9Zm8.3 1.2L21 21.5V12.9h-9.7v7.2Zm0-16.2v7.2H21V2.5l-9.7 1.4Z" />
        </svg>
      );
    case "mac":
    case "ios":
      return (
        <svg {...common}>
          <path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.7-1-2.7-4.1ZM13.9 5c.7-.9 1.2-2 1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5Z" />
        </svg>
      );
    case "android":
      return (
        <svg {...common}>
          <path d="M17.6 9.5 19.4 6.4a.4.4 0 0 0-.7-.4l-1.8 3.1A10.9 10.9 0 0 0 12 8c-1.8 0-3.4.4-4.9 1.1L5.3 6a.4.4 0 0 0-.7.4l1.8 3.1A9.4 9.4 0 0 0 1.5 17h21a9.4 9.4 0 0 0-4.9-7.5ZM7 14.4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm10 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
        </svg>
      );
    default:
      // Linux: a terminal prompt reads clearer at 14px than a penguin.
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="2.5" y="4" width="19" height="16" rx="3" />
          <path d="m7 10 3 2.5L7 15M12.5 15.5H17" />
        </svg>
      );
  }
}

const BUTTON_CLASS =
  "group mt-[clamp(1.25rem,4vh,2.5rem)] inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-7 py-4 text-base font-bold backdrop-blur-xl transition-all duration-200 [@media(hover:hover)]:hover:scale-105 [@media(hover:hover)]:hover:border-white/40 [@media(hover:hover)]:hover:bg-white/20 [@media(hover:hover)]:hover:shadow-[0_0_28px_rgba(255,255,255,0.22)] active:scale-[0.97] sm:px-9 sm:py-5 sm:text-lg";

export default function DownloadPage() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const detected = useMemo(() => detectPlatform(), []);
  const [platform, setPlatform] = useState<DevicePlatform>(
    () => platformFromParam(params.get("for"), detected) ?? detected,
  );
  const [copied, setCopied] = useState(false);
  const desktopApp = useMemo(() => desktopAppMarker(), []);

  const isDesktop = DESKTOP_PLATFORMS.has(platform);
  const desktopRelease = useRelease("desktop", isDesktop);
  const androidRelease = useRelease("android", platform === "android");

  // The address people share. /apk keeps its own canonical (it has years of
  // links and search history); everything else is /download.
  const onApk = pathname.replace(/\/+$/, "") === "/apk";
  const pageUrl = `${SITE}${onApk ? "/apk" : "/download"}`;
  const ogImage = `${SITE}/og/${onApk ? "apk" : "download"}.jpg`;

  // On a computer, the phone views carry a QR code that opens this page on the
  // phone with that device already picked.
  const onComputer = DESKTOP_PLATFORMS.has(detected);
  const qrTarget = `${SITE}/download?for=${platform}`;
  const qrSvg = useMemo(() => {
    if (!onComputer || isDesktop) return "";
    const qr = qrcode(0, "M");
    qr.addData(qrTarget);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }, [onComputer, isDesktop, qrTarget]);

  const pick = (next: DevicePlatform) => {
    setPlatform(next);
    const p = new URLSearchParams(params);
    if (next === detected) p.delete("for");
    else p.set("for", next);
    setParams(p, { replace: true });
  };

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const openShare = (url: string) => window.open(url, "_blank", "noopener,noreferrer,width=600,height=460");
  const encodedUrl = encodeURIComponent(pageUrl);
  const encodedText = encodeURIComponent(t("download.shareText"));

  const name = (p: DevicePlatform) => t(`download.device.${p}`);

  // Everything the hero shows for the picked device.
  const installedHere = Boolean(desktopApp && isDesktop && desktopApp.os === platform);
  const view = (() => {
    const desktopMeta = (file: keyof typeof DESKTOP_FILES, base: string) =>
      [
        base,
        desktopRelease && `v${desktopRelease.version}`,
        desktopRelease?.sizes[DESKTOP_FILES[file]],
      ]
        .filter(Boolean)
        .join(" · ");
    switch (platform) {
      case "windows":
        return {
          title: t("download.windows.title"),
          subtitle: t("download.desktopSubtitle"),
          href: desktopDownloadUrl("windows"),
          button: t("download.windows.button"),
          meta: desktopMeta("windows", t("download.windows.meta")),
          hint: t("download.windows.hint"),
          extra: { href: desktopDownloadUrl("windowsMsi"), label: t("download.windows.msi") },
        };
      case "mac":
        return {
          title: t("download.mac.title"),
          subtitle: t("download.desktopSubtitle"),
          href: desktopDownloadUrl("mac"),
          button: t("download.mac.button"),
          meta: desktopMeta("mac", t("download.mac.meta")),
          hint: t("download.mac.hint"),
          extra: null,
        };
      case "linux":
        return {
          title: t("download.linux.title"),
          subtitle: t("download.desktopSubtitle"),
          href: desktopDownloadUrl("linux"),
          button: t("download.linux.button"),
          meta: desktopMeta("linux", t("download.linux.meta")),
          hint: t("download.linux.hint"),
          extra: { href: desktopDownloadUrl("linuxDeb"), label: t("download.linux.deb") },
        };
      case "ios":
        return {
          title: t("download.ios.title"),
          subtitle: t("download.ios.subtitle"),
          href: APP_STORE_URL,
          button: t("download.ios.button"),
          meta: t("download.ios.meta"),
          hint: "",
          extra: null,
        };
      default:
        return {
          title: t("apk.title"),
          subtitle: t("apk.subtitle"),
          href: ANDROID_APK_URL,
          button: t("apk.download"),
          meta: [
            androidRelease && `v${androidRelease.version}`,
            androidRelease?.sizes["dehub.apk"],
            androidRelease?.date,
            "Android 8+",
          ]
            .filter(Boolean)
            .join(" · "),
          hint: t("apk.installHint"),
          extra: { href: GOOGLE_PLAY_URL, label: t("apk.googlePlay"), external: true },
        };
    }
  })();
  const external = platform === "ios";

  // A WebPage about the apps, as the edge renders it for crawlers: Google's
  // Software App result requires a rating or review, which we do not have,
  // and without one the page is reported as an invalid item.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Download Riftn",
    alternateName: "Riftn APK",
    description: t("download.ldDescription"),
    url: pageUrl,
    significantLink: [desktopDownloadUrl("windows"), desktopDownloadUrl("mac"), desktopDownloadUrl("linux"), ANDROID_APK_URL],
    about: { "@type": "Thing", name: "Riftn", sameAs: [GOOGLE_PLAY_URL, APP_STORE_URL] },
    image: ogImage,
    publisher: {
      "@type": "Organization",
      name: "Riftn",
      url: SITE,
      sameAs: ["https://x.com/riftn_com", "https://t.me/riftn_com", "https://git.riftn.com/RiftnApps", GOOGLE_PLAY_URL],
    },
  };

  // One screen, no scroll. Below 600px of height (a phone in landscape) the
  // box grows and scrolls instead, so the download button is never clipped.
  return (
    <div
      data-glass-page
      data-download-platform={platform}
      className="relative h-[100dvh] w-full overflow-hidden bg-black text-white [@media(max-height:640px)]:h-auto [@media(max-height:640px)]:min-h-[100dvh] [@media(max-height:640px)]:overflow-y-auto"
    >
      <SEOHead
        title={t(onApk ? "apk.seoTitleAll" : "download.seoTitle")}
        description={t(onApk ? "apk.seoDescriptionAll" : "download.seoDescription")}
        url={pageUrl}
        image={ogImage}
        jsonLd={jsonLd}
      />

      <NebulaParticlesBg />

      {/* Floor wash: lifts the copy off the particle field without a panel. */}
      <div
        aria-hidden="true"
        data-dark-backdrop
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)_35%,rgba(0,0,0,0.75)_100%)]"
      />

      <Link
        to="/app"
        className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 text-xs text-white/60 transition-colors hover:text-white sm:left-6 sm:top-6 sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("apk.back")}
      </Link>

      <Link
        to={TV_APP_PAGE}
        className="absolute right-4 top-4 z-20 text-xs text-white/60 transition-colors hover:text-white sm:right-6 sm:top-6 sm:text-sm"
      >
        {t("tvAppPage.apkLink", { defaultValue: TV_APP_COPY.apkLink })}
      </Link>

      <main className="relative z-10 flex h-full flex-col items-center justify-center px-4 pb-[clamp(3.5rem,9vh,4.5rem)] pt-14 text-center">
        <img
          src={riftnWordmark}
          alt="Riftn"
          className="h-[clamp(1.25rem,3.2vh,2rem)] w-auto object-contain opacity-90"
        />

        {/* Device pill. Opens on the device this page was loaded on. */}
        <div
          role="tablist"
          aria-label={t("apk.tabsLabel")}
          className="mt-[clamp(1rem,3.5vh,2rem)] flex max-w-full items-center justify-center gap-0.5 rounded-xl sm:gap-1 border border-white/15 bg-white/5 p-1 backdrop-blur-xl"
        >
          {DEVICE_PLATFORMS.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              data-platform={p}
              aria-selected={platform === p}
              onClick={() => pick(p)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition-colors sm:px-3.5 sm:text-sm",
                platform === p ? "bg-white text-black" : "text-white/70 [@media(hover:hover)]:hover:text-white",
              )}
            >
              <PlatformMark platform={p} className="max-sm:hidden" />
              {name(p)}
            </button>
          ))}
        </div>

        <div data-scene-pane="roomy" className="mt-[clamp(0.75rem,3vh,1.75rem)] flex max-w-full flex-col items-center">
        <h1 className="max-w-[15ch] text-[clamp(2.25rem,min(9vw,8vh),4.5rem)] font-black italic leading-[0.95] tracking-tight">
          {installedHere ? t("download.installed.title") : view.title}
        </h1>

        <p className="mt-[clamp(0.75rem,2.2vh,1.25rem)] max-w-[38ch] text-balance text-sm leading-relaxed text-white/70 sm:max-w-[46ch] sm:text-base">
          {installedHere ? t("download.installed.subtitle") : view.subtitle}
        </p>

        {installedHere ? (
          <span className={cn(BUTTON_CLASS, "cursor-default opacity-80 [@media(hover:hover)]:hover:scale-100")}>
            <Check className="h-5 w-5" />
            {t("apk.installed")}
          </span>
        ) : (
          <a
            href={view.href}
            data-download-button
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className={BUTTON_CLASS}
          >
            {platform === "ios" ? (
              <PlatformMark platform="ios" className="h-5 w-5" />
            ) : (
              <Download className="h-5 w-5 transition-transform duration-200 group-hover:translate-y-0.5" />
            )}
            {view.button}
          </a>
        )}

        <p className="mt-[clamp(0.75rem,2.2vh,1.25rem)] text-[11px] text-white/55 sm:text-xs">
          {installedHere && desktopApp ? `v${desktopApp.version}` : view.meta}
        </p>
        {!installedHere && view.hint ? (
          <p data-download-hint className="mt-1.5 max-w-[46ch] text-xs leading-relaxed text-white/60">
            {view.hint}
          </p>
        ) : null}

        {qrSvg ? (
          <div
            data-apk-qr
            className="mt-[clamp(0.75rem,2.5vh,1.5rem)] flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-2 pr-4 backdrop-blur-xl [@media(max-height:700px)]:hidden"
          >
            <div
              role="img"
              aria-label={t("download.qrLabel")}
              className="size-[clamp(4.5rem,12vh,6.5rem)] shrink-0 rounded-xl bg-white p-1.5 [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <p className="max-w-[18ch] text-left text-xs leading-snug text-white/75 sm:text-sm">{t("download.qr")}</p>
          </div>
        ) : null}

        <div className="mt-3 flex flex-col items-center gap-2">
          {!installedHere && view.extra ? (
            <a
              href={view.extra.href}
              data-download-extra
              {...("external" in view.extra && view.extra.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="text-xs text-white/60 underline-offset-4 transition-colors hover:text-white hover:underline"
            >
              {view.extra.label}
            </a>
          ) : null}
          <Link
            to="/app"
            className="text-xs text-white/60 underline underline-offset-4 transition-colors hover:text-white"
          >
            {t("apk.useInBrowser")}
          </Link>
        </div>
        </div>
      </main>

      {/* Share row on the floor of the viewport, so it never pushes the hero. */}
      <div className="absolute inset-x-0 bottom-5 z-20 flex items-center justify-center gap-2 sm:bottom-7 sm:gap-2.5 [@media(max-height:640px)]:static [@media(max-height:640px)]:pb-5">
        <button
          type="button"
          onClick={() => openShare(`https://x.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`)}
          aria-label={t("apk.shareX")}
          className="rounded-xl border border-white/15 bg-white/5 p-2.5 backdrop-blur-xl transition-all duration-200 hover:border-white/40 hover:bg-white/15"
        >
          {/* lucide ships the retired bird mark, so the X glyph is inline. */}
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => openShare(`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`)}
          aria-label={t("apk.shareFacebook")}
          className="rounded-xl border border-white/15 bg-white/5 p-2.5 backdrop-blur-xl transition-all duration-200 hover:border-white/40 hover:bg-white/15"
        >
          <Facebook className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => openShare(`https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`)}
          aria-label={t("apk.shareTelegram")}
          className="rounded-xl border border-white/15 bg-white/5 p-2.5 backdrop-blur-xl transition-all duration-200 hover:border-white/40 hover:bg-white/15"
        >
          <Send className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(pageUrl);
            setCopied(true);
          }}
          aria-label={t("apk.copyLink")}
          className="rounded-xl border border-white/15 bg-white/5 p-2.5 backdrop-blur-xl transition-all duration-200 hover:border-white/40 hover:bg-white/15"
        >
          {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
