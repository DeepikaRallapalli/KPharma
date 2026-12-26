/**
 * Audio helpers for streaming 16kHz 16-bit little-endian PCM to Gemini Live API
 * and encoding uploaded audio files for Gemini batch transcription.
 */

const TARGET_SAMPLE_RATE = 16000;

/**
 * Downsamples Float32 mono PCM from any hardware sample rate to 16kHz Int16 LE.
 */
export function downsampleTo16kInt16(
  input: Float32Array,
  sourceSampleRate: number
): Int16Array {
  if (input.length === 0) return new Int16Array(0);

  if (!sourceSampleRate || sourceSampleRate === TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const sample = Math.max(-1, Math.min(1, input[i]));
      out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }
    return out;
  }

  const ratio = sourceSampleRate / TARGET_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    const interpolated = s0 + (s1 - s0) * frac;
    const sample = Math.max(-1, Math.min(1, interpolated));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }

  return out;
}

/**
 * Converts an Int16Array buffer into a base64 string without call stack overflow.
 */
export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Infers a fallback MIME type when browsers leave `file.type` empty.
 */
function inferAudioMimeType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
      return 'audio/mp4';
    case 'mp4':
      return 'audio/mp4';
    case 'ogg':
    case 'oga':
      return 'audio/ogg';
    case 'webm':
      return 'audio/webm';
    case 'aac':
      return 'audio/aac';
    case 'flac':
      return 'audio/flac';
    default:
      return '';
  }
}

/**
 * Reads an audio File into raw base64 data (without the data-URL prefix).
 */
export function fileToBase64(
  file: File
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not read the selected audio file.'));
        return;
      }
      const base64 = result.slice(commaIdx + 1);
      const mimeType = inferAudioMimeType(file);
      resolve({ base64, mimeType });
    };
    reader.onerror = () => reject(new Error('Failed to read audio file from disk.'));
    reader.readAsDataURL(file);
  });
}
