'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { useUi } from '@/components/ui/overlay';

const LONGEST = 5 * 60; // seconds
const KINDS = [['audio/webm;codecs=opus', 'webm'], ['audio/mp4', 'm4a'], ['audio/ogg;codecs=opus', 'ogg']] as const;
const time = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Records from the microphone and sends the result as a file. Nothing is recorded before the button is pressed. */
export function VoiceButton({ send, onRecording, disabled }: { send: (file: File) => Promise<boolean>; onRecording: (on: boolean) => void; disabled: boolean }) {
  const { toast } = useUi();
  const [seconds, setSeconds] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const keep = useRef(false);
  const gone = useRef(false);

  const release = () => { recorder.current?.stream.getTracks().forEach((t) => t.stop()); recorder.current = null; };
  useEffect(() => { gone.current = false; return () => { gone.current = true; keep.current = false; release(); }; }, []);
  const on = seconds !== null;
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setSeconds((s) => (s ?? 0) + 1), 1000);
    return () => clearInterval(timer);
  }, [on]);
  const stop = (use: boolean) => { keep.current = use; if (recorder.current?.state === 'recording') recorder.current.stop(); };
  useEffect(() => { if ((seconds ?? 0) >= LONGEST) stop(true); }, [seconds]);

  const start = async () => {
    const kind = typeof MediaRecorder === 'undefined' ? undefined : KINDS.find(([type]) => MediaRecorder.isTypeSupported(type));
    if (!kind || !navigator.mediaDevices) return toast('This browser cannot record voice messages here.');
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
      return toast(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Allow the microphone for this site in your browser to record.' : 'No microphone was found.');
    }
    if (gone.current) return stream.getTracks().forEach((t) => t.stop());
    const parts: Blob[] = [];
    const r = new MediaRecorder(stream, { mimeType: kind[0] });
    recorder.current = r;
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => {
      release();
      if (gone.current) return;
      setSeconds(null);
      onRecording(false);
      if (keep.current && parts.length) void send(new File(parts, `Voice message.${kind[1]}`, { type: kind[0].split(';')[0] }));
    };
    r.start();
    setSeconds(0);
    onRecording(true);
  };
  if (!on) return <button type="button" className="btn ghost icon" aria-label="Record a voice message" title="Record a voice message" disabled={disabled} onClick={start}><Icon name="mic" /></button>;
  return (
    <div className="recording">
      <i className="recdot" /><span role="status">Recording</span><span className="num" aria-hidden="true">{time(seconds)}</span>
      <button type="button" className="btn push" onClick={() => stop(false)}>Cancel</button>
      <button type="button" className="btn main" onClick={() => stop(true)}><Icon name="send" />Send voice message</button>
    </div>
  );
}
