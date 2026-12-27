// Who may hand in a stage's speaker timeline.
//
// The timeline labels the voices in a transcript (host, text-to-speech,
// soundboard). It is recorded by the host's own client, so only the host's
// signed request, or one of our own services passing it along, is believed.
// Anyone else still gets their recording processed, just without labels of
// their own choosing.
import { requireDeHubAuth, serviceClient } from "./auth.ts";

const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

export async function trustedStageTimeline(req: Request, stageId: string, timeline: unknown): Promise<unknown[]> {
  if (!Array.isArray(timeline) || timeline.length === 0) return [];

  const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (SERVICE_KEY && bearer === SERVICE_KEY) return timeline;

  if (!req.headers.get("x-dehub-token")) return [];
  const auth = await requireDeHubAuth(req);
  if (!auth.ok) return [];
  const { data: stage } = await serviceClient()
    .from("audio_spaces")
    .select("host_wallet_address")
    .eq("id", stageId)
    .maybeSingle();
  return stage?.host_wallet_address?.toLowerCase() === auth.wallet ? timeline : [];
}
