import { invokeAi, readFunctionError } from '@/lib/ai-invoke';
import { ownKeyHeaders } from '@/lib/api/dehub/own-key-headers';
import { supabase } from '@/integrations/supabase/client';
import { keepsMeaning, tidyDictationLocally } from '@/lib/dictation-tidy';

/**
 * Turn one recorded take into tidy text. Throws with a readable message when
 * nothing usable came back; `noSpeech` is that message for a silent take.
 */
export async function writeUpTake(file: File, noSpeech: string): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  form.append('diarize', 'false');
  form.append('tagAudioEvents', 'false');
  const { data, error } = await invokeAi<{ text?: string }>('elevenlabs-transcribe', { body: form });
  if (error) throw new Error(await readFunctionError(error, data));
  const spoken = tidyDictationLocally(data?.text ?? '');
  if (!spoken) throw new Error(noSpeech);
  try {
    const { data: tidy } = await supabase.functions.invoke<{ enhancedText?: string }>('enhance-text', {
      body: { text: spoken, mode: 'grammar' }, headers: ownKeyHeaders(),
    });
    const better = tidy?.enhancedText?.trim();
    if (better && keepsMeaning(spoken, better)) return better;
  } catch { /* The spoken words are already clean enough to keep. */ }
  return spoken;
}
