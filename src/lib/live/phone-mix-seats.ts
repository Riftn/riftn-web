import type { GuestTile } from '@/lib/livepeer/guest-mixer';

export interface MixSeat { id: string; uid: number; label: string; muted: boolean }
export interface MixSource { uid: number; video?: MediaStreamTrack; audio?: MediaStreamTrack }

// A seat is permission to include a specific publisher, not the entire channel.
export function phoneTiles(seats: MixSeat[], sources: MixSource[]): GuestTile[] {
  return seats.slice(0, 3).map((seat) => {
    const source = sources.find((user) => user.uid === seat.uid);
    return {
      id: seat.id, label: seat.label, muted: seat.muted,
      video: source?.video?.readyState === 'live' ? source.video : null,
      audio: !seat.muted && source?.audio?.readyState === 'live' ? source.audio : null,
    };
  });
}
