/**
 * A creator's overlay, drawn over their stream in the viewer's own player.
 *
 * This is the in-app half of stream overlays: every Riftn viewer draws the
 * creator's widgets locally from the stream's room events, whatever the stream
 * is coming from — a phone, a browser, a capture card or OBS. The other half is
 * the OBS browser source, which burns the same widgets into the video; when the
 * creator has switched to that (`renderIn: 'video'`), this layer draws only the
 * chat box, or every alert would land twice. Chat is never burned in: whether it
 * belongs on the picture depends on where the viewer is watching.
 *
 * Loaded on demand by the live card, which is on the boot path.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import '@/styles/live-overlay.css';
import { useLiveRoomEvents } from '@/hooks/use-live-room-events';
import { useOverlayChat } from '@/hooks/use-overlay-chat';
import { streamOverlayKey } from '@/hooks/use-stream-overlay';
import { useVideoPictureRect } from '@/hooks/use-video-picture-rect';
import { drawOrder, placeWidget, rectFor } from '@/lib/live-overlay/layout';
import { isAlertKind, isKnownKind, newWidget, type OverlayKind } from '@/lib/live-overlay/registry';
import type { OverlayWidget, PublicOverlay } from '@/lib/live-overlay/types';
import { isTipTtsEnabled } from '@/lib/live/tip-tts';
import { createOverlayEventBus, OverlayEventContext } from './overlay-events';
import { OverlayWidgetView } from './overlay-widgets';
import { createRuleBus, RuleAudio, RuleBusContext } from './rule-bus';
import { PollContext, PollWidget, useStreamPoll } from './poll';
import { OverlayCreatorContext, SubathonContext, useStreamSubathon } from './subathon';
import { HypeContext, useStreamHype } from './hype-train';
import { useFxLayer } from './fx/use-fx-layer';

const FxHits = lazy(() => import('./fx/FxHits').then((m) => ({ default: m.FxHits })));

interface Props {
  streamId: string;
  overlay: PublicOverlay;
  showChatOverlay?: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** The post's token id: the stream's chat room is keyed on it, not on streamId. */
  tokenId?: string | number | null;
  /** The creator's address, for widgets that read the creator's own data (points). */
  creator?: string | null;
  /** The viewer's own switch for effects and entrances over the picture. */
  effects?: boolean;
  /** Someone tapped in a ranking. */
  onPerson?: (user: { username?: string; address?: string }) => void;
  /** The audience figure the card already shows, until the room sends one. */
  initialViewers: number;
}

export default function LiveOverlayLayer({ streamId, tokenId, overlay, videoRef, initialViewers, creator, showChatOverlay = true, effects = true, onPerson }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  const picture = useVideoPictureRect(layerRef, videoRef);
  const queryClient = useQueryClient();
  const bus = useMemo(() => createOverlayEventBus(), []);
  const widgetsRef = useRef<HTMLDivElement>(null);
  const inApp = overlay.renderIn === 'app';
  const fx = useFxLayer(overlay.widgets);

  const visible = useMemo(
    () =>
      drawOrder(
        overlay.widgets.filter(
          (w) => w.enabled && w.kind !== 'poll' && isKnownKind(w.kind) &&
            (w.kind === 'chat_box' ? showChatOverlay : overlay.renderIn === 'app') &&
            // The full gift over the player is this alert here; only a banner is drawn in its place.
            (w.kind !== 'tip_alert' || w.settings?.style === 'banner') &&
            !(overlay.controls?.alertsPaused && isAlertKind(w.kind)) &&
            !fx.takes(w),
        ),
      ),
    [overlay, showChatOverlay, fx],
  );

  const order = useMemo(() => drawOrder(overlay.widgets), [overlay.widgets]);

  // A poll is the one thing viewers touch, so it is drawn whatever renderIn
  // says: over an OBS stream it lands on the same spot as the burned-in copy
  // and covers it with buttons. Where the creator placed it, or the default spot.
  const { walletAddress } = useAuth();
  const polls = useStreamPoll(streamId, true, walletAddress);
  const subathon = useStreamSubathon(streamId, overlay.subathon);
  // Only fetched when the creator placed the widget: the player's own bar covers everyone else.
  const hype = useStreamHype((inApp && fx.state?.wantsTrain) || overlay.widgets.some((w) => w.enabled && w.kind === 'hype_train') ? streamId : null);
  const pollWidget = useMemo(
    () => overlay.widgets.find((w) => w.enabled && w.kind === 'poll') ?? newWidget('poll', []),
    [overlay],
  );

  // Joined even while there is nothing to draw: a creator who adds their first
  // widget mid-stream, or switches back from OBS, is heard through this.
  useLiveRoomEvents(streamId, true, (event) => {
    if (event.type === 'overlayUpdated') {
      void queryClient.invalidateQueries({ queryKey: streamOverlayKey(streamId) });
      return;
    }
    bus.publish(event);
  });
  const dressedChat = !!fx.state?.wantsChat && (inApp || showChatOverlay);
  useOverlayChat(tokenId, visible.some((w) => w.kind === 'chat_box') || dressedChat, bus.publish, true);

  const stage = fx.state?.stage;
  const answers = polls.poll?.options.length;
  const place = useCallback(
    (w: OverlayWidget) => {
      const at = placeWidget(rectFor(w, picture.portrait), picture);
      if (!stage || !answers || w.kind !== 'poll') return at;
      const b = stage.touchable(w, { x: at.left, y: at.top, w: at.width, h: at.height }, { x: picture.left, y: picture.top, w: picture.width, h: picture.height });
      return { ...at, top: b.y, height: b.h };
    },
    [picture, stage, answers],
  );
  // The same rule as above, for the widgets the engine draws. The poll is always the player's.
  const shows = useCallback((w: OverlayWidget) => w.kind === 'poll' || (w.kind === 'chat_box' ? showChatOverlay : inApp), [showChatOverlay, inApp]);
  // Sounds follow the player: nothing is heard over a muted stream.
  const loudness = useCallback(() => {
    const video = videoRef.current;
    return !inApp || !isTipTtsEnabled() || !video || video.muted ? 0 : video.volume;
  }, [videoRef, inApp]);
  const pollTaken = fx.takes(pollWidget);

  // Fired stream rules: heard here only while the overlay is drawn in the app.
  // When OBS burns it into the video, the OBS page plays them — once.
  const rules = useMemo(() => createRuleBus(), []);
  useEffect(() => {
    if (!inApp || !streamId) return;
    let cancelled = false;
    let sub: { leave: () => void } | null = null;
    import('@/lib/api/dehub/overlay-control')
      .then(({ watchStreamRules }) => {
        if (!cancelled) sub = watchStreamRules(streamId, rules.publish);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      sub?.leave();
    };
  }, [inApp, streamId, rules]);

  return (
    <OverlayEventContext.Provider value={bus}>
    <SubathonContext.Provider value={subathon}>
    <HypeContext.Provider value={hype}>
    <OverlayCreatorContext.Provider value={creator ?? ''}>
      <RuleBusContext.Provider value={rules}>
        {inApp && <RuleAudio playLive />}
        <div ref={layerRef} data-live-overlay data-overlay-layer aria-hidden>
          <div ref={widgetsRef} style={{ position: 'absolute', inset: 0 }}>
          {fx.Layer && (
            <fx.Layer
              overlay={overlay}
              picture={picture}
              place={place}
              shows={shows}
              full={inApp}
              streamId={streamId}
              creator={creator ?? ''}
              poll={polls.poll}
              myVote={polls.myVote}
              subathon={subathon}
              hype={hype}
              viewers={initialViewers}
              sound={loudness}
              effects={effects}
              shakes={widgetsRef}
              onState={fx.onState}
            />
          )}
          {picture.width > 0 &&
            visible.map((widget) => (
              <div key={widget.id} data-overlay-widget={widget.kind} style={fx.Layer ? { ...boxStyle(widget, picture), zIndex: 1 + order.indexOf(widget) } : boxStyle(widget, picture)}>
                <OverlayWidgetView
                  kind={widget.kind as OverlayKind}
                  settings={widget.settings || {}}
                  streamId={streamId}
                  stats={overlay.stats}
                  initialViewers={initialViewers}
                />
              </div>
            ))}
          </div>
        </div>
        {picture.width > 0 && fx.state && (
          <div data-live-overlay data-overlay-layer>
            <Suspense fallback={null}>
              <FxHits state={fx.state} widgets={overlay.widgets} place={place} inApp={inApp} polls={polls} onPerson={onPerson} />
            </Suspense>
          </div>
        )}
        {picture.width > 0 && polls.poll && !pollTaken && (
          <div data-live-overlay data-overlay-layer>
            <div data-overlay-widget="poll" style={boxStyle(pollWidget, picture)}>
              <PollContext.Provider value={{ ...polls, interactive: true }}>
                <PollWidget settings={pollWidget.settings || {}} />
              </PollContext.Provider>
            </div>
          </div>
        )}
      </RuleBusContext.Provider>
    </OverlayCreatorContext.Provider>
    </HypeContext.Provider>
    </SubathonContext.Provider>
    </OverlayEventContext.Provider>
  );
}

function boxStyle(widget: OverlayWidget, picture: ReturnType<typeof useVideoPictureRect>): CSSProperties {
  const box = placeWidget(rectFor(widget, picture.portrait), picture);
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    '--ow-h': `${box.height}px`,
    '--ow-w': `${box.width}px`,
  } as CSSProperties;
}
