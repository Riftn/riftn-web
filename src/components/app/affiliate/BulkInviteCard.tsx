import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AppState } from "@/components/app/AppState";
import {
  AFFILIATE_INVITE_MAX,
  loadAffiliateInvites,
  parseInvitePaste,
  sendAffiliateInvites,
  type AffiliateInviteSendResult,
  type AffiliateInviteState,
} from "@/lib/affiliate-invites";

const LIST_PAGE_SIZE = 10;

function shortDate(iso: string | null, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/**
 * Paste up to 50 friends' emails and send each a short invite carrying your
 * link, with a preview of the email first and a list of who joined. Limits are
 * the server's (50 a day, no re-invite inside 30 days, no existing accounts);
 * until the mailer is live the card shows a calm "coming shortly" state.
 */
export function BulkInviteCard({ wallet, senderName, active }: { wallet: string; senderName: string | null; active: boolean }) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<AffiliateInviteState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [text, setText] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<AffiliateInviteSendResult | null>(null);
  const [visible, setVisible] = useState(LIST_PAGE_SIZE);
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    try {
      const next = await loadAffiliateInvites();
      if (id !== request.current) return;
      setState(next);
      setLoadFailed(false);
    } catch {
      if (id !== request.current) return;
      setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void load();
  }, [active, wallet, load]);

  const parsed = useMemo(() => parseInvitePaste(text), [text]);
  const count = parsed.emails.length;
  const remaining = state?.remaining ?? 0;
  const tooMany = count > AFFILIATE_INVITE_MAX;
  const overToday = !tooMany && count > remaining;
  const name = senderName?.trim() || t("affiliateInvite.email.friend");

  const send = async () => {
    if (!count || tooMany || overToday || sending) return;
    setSending(true);
    setResult(null);
    try {
      const res = await sendAffiliateInvites(parsed.emails, i18n.resolvedLanguage || i18n.language || "en");
      setResult(res);
      if (res.sent.length > 0) {
        toast.success(t("affiliateInvite.sentToast", { n: res.sent.length }));
        setText("");
        setShowPreview(false);
      }
      setState((s) => (s ? { ...s, remaining: res.remaining } : s));
      void load();
    } catch {
      toast.error(t("affiliateInvite.sendFailed"));
      void load();
    } finally {
      setSending(false);
    }
  };

  const invites = state?.invites ?? [];
  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const skippedCount = result?.skipped.length ?? 0;

  return (
    <Card data-kit-section className="border-white/10 bg-white/[0.03] backdrop-blur">
      <CardContent data-card-body className="space-y-4 p-4">
        <div>
          <h2 className="text-lg font-semibold text-white">{t("affiliateInvite.title")}</h2>
          <p className="text-sm text-white/60">{t("affiliateInvite.subtitle", { max: AFFILIATE_INVITE_MAX })}</p>
        </div>

        {!state && !loadFailed ? (
          <Skeleton className="h-[148px] w-full rounded-[10px]" />
        ) : loadFailed && !state ? (
          <AppState
            kind="error"
            size="compact"
            title={t("common.failedToLoad")}
            primaryAction={{ label: t("common.retry"), onClick: () => { setLoadFailed(false); void load(); } }}
          />
        ) : state && !state.available ? (
          <AppState
            icon="email"
            size="compact"
            title={t("affiliateInvite.comingTitle")}
            description={t("affiliateInvite.comingBody")}
          />
        ) : state ? (
          <>
            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-xs font-medium text-white/70">
                <span>{t("affiliateInvite.fieldLabel")}</span>
                <span className={tooMany ? "text-red-400" : "text-white/50"}>
                  {t("affiliateInvite.counter", { n: count, max: AFFILIATE_INVITE_MAX })}
                </span>
              </span>
              <textarea
                className="flex min-h-28 w-full rounded-[10px] border border-white/15 !bg-black/50 px-3 py-2 text-base md:text-sm !text-white placeholder:text-white/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                value={text}
                onChange={(e) => { setText(e.target.value); setResult(null); }}
                placeholder={t("affiliateInvite.placeholder")}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                inputMode="email"
              />
            </label>

            <div className="space-y-1 text-xs">
              <p className="text-white/60">
                {t("affiliateInvite.remaining", { n: remaining, max: state.limit })}
                {" · "}
                {t("affiliateInvite.rules")}
              </p>
              {parsed.invalid.length > 0 && (
                <p className="text-red-400">{t("affiliateInvite.invalid", { list: parsed.invalid.slice(0, 3).join(", ") })}</p>
              )}
              {tooMany && <p className="text-red-400">{t("affiliateInvite.tooMany", { max: AFFILIATE_INVITE_MAX })}</p>}
              {overToday && <p className="text-red-400">{remaining > 0 ? t("affiliateInvite.overToday", { n: remaining }) : t("affiliateInvite.limitReached")}</p>}
            </div>

            {showPreview && (
              <div className="rounded-2xl border border-white/10 bg-black p-5 text-center" data-keep-dark>
                <p className="text-left text-xs text-white/55">
                  <span className="font-semibold text-white/75">{t("affiliateInvite.subjectLabel")}</span>{" "}
                  {t("affiliateInvite.email.subject", { name })}
                </p>
                <div className="mt-4 border-t border-white/10 pt-5">
                  <h3 className="text-xl font-bold text-white">{t("affiliateInvite.email.subject", { name })}</h3>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/65">{t("affiliateInvite.email.lede", { name })}</p>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/65">{t("affiliateInvite.email.how")}</p>
                  <span className="mt-5 inline-flex h-[42px] items-center rounded-[10px] bg-white px-5 text-sm font-semibold text-black">
                    {t("affiliateInvite.email.button")}
                  </span>
                  <p className="mx-auto mt-4 max-w-md text-xs text-white/50">{t("affiliateInvite.email.linkLine")} riftn.com/r/…</p>
                  <p className="mx-auto mt-4 max-w-md text-[11px] leading-relaxed text-white/45">{t("affiliateInvite.email.footnote", { name })}</p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" className="h-[42px] rounded-[10px]" onClick={() => setShowPreview((v) => !v)}>
                {showPreview ? t("affiliateInvite.hidePreview") : t("affiliateInvite.preview")}
              </Button>
              <Button
                className="h-[42px] rounded-[10px]"
                onClick={() => void send()}
                loading={sending}
                disabled={!count || tooMany || overToday}
              >
                {t("affiliateInvite.send", { n: count })}
              </Button>
            </div>

            {result && (result.sent.length > 0 || skippedCount > 0) && (
              <p className="text-xs text-white/60" role="status">
                {t("affiliateInvite.resultLine", { sent: result.sent.length, skipped: skippedCount })}
                {skippedCount > 0 ? ` ${t("affiliateInvite.skippedWhy")}` : ""}
              </p>
            )}

            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-white">{t("affiliateInvite.listTitle")}</h3>
                {state.total > 0 && (
                  <span className="text-xs text-white/60">{t("affiliateInvite.listSummary", { joined: state.joined, total: state.total })}</span>
                )}
              </div>
              {invites.length === 0 ? (
                <p className="text-xs text-white/50">{t("affiliateInvite.listEmpty")}</p>
              ) : (
                <ul className="divide-y divide-white/10 rounded-[10px] border border-white/10">
                  {invites.slice(0, visible).map((row) => (
                    <li key={`${row.email}:${row.sentAt}`} className="flex min-h-[44px] items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate text-white/85">{row.email}</span>
                      {row.joinedAt ? (
                        <span className="shrink-0 font-semibold text-white">{t("affiliateInvite.joinedOn", { date: shortDate(row.joinedAt, locale) })}</span>
                      ) : (
                        <span className="shrink-0 text-white/55">{t("affiliateInvite.invitedOn", { date: shortDate(row.sentAt, locale) })}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {visible < invites.length && (
                <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + LIST_PAGE_SIZE)}>
                  {t("affiliateInvite.showMore", { n: invites.length - visible })}
                </Button>
              )}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
