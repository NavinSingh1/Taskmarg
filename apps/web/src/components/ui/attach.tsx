'use client';
import { type ClipboardEvent, type DragEvent, useEffect, useRef, useState } from 'react';
import { useConfig } from '@/hooks/queries';
import { fileSize } from '@/lib/tasks';
import type { SentFile } from '@/lib/types';
import { Icon } from './icon';
import { useUi } from './overlay';

/** Most files one comment or chat message can carry; the server allows the same. */
export const MAX_FILES = 10;
/** Pictures the server will show inside the page. SVG is left out on purpose. */
const PICTURE = /^image\/(png|jpeg|gif|webp)$/;
/** Sound the server will play inside the page. */
const SOUND = /^audio\/(webm|ogg|mp4|mpeg|wav)$/;
const BLOCKED = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|jar|apk|dll|sh)$/i;

/** Files chosen for a comment or message that is not sent yet. */
export function usePicked() {
  const { data: config } = useConfig();
  const { toast } = useUi();
  const [files, setFiles] = useState<File[]>([]);
  const add = (list: FileList | File[] | null) => {
    const limit = config?.maxUploadMb ?? 25;
    const chosen = [...(list ?? [])];
    if (!chosen.length) return;
    const big = chosen.find((f) => f.size > limit * 1048576);
    if (big) return toast(`${big.name} is too large. Files can be up to ${limit} MB each.`);
    const program = chosen.find((f) => BLOCKED.test(f.name));
    if (program) return toast('Programs and scripts cannot be attached.');
    setFiles((now) => {
      const next = [...now, ...chosen];
      if (next.length > MAX_FILES) toast(`Send up to ${MAX_FILES} files at a time.`);
      return next.slice(0, MAX_FILES);
    });
  };
  const remove = (i: number) => setFiles((now) => now.filter((_, j) => j !== i));
  const clear = () => setFiles([]);
  /** Lets people drop files on the box, or paste a screenshot into it. */
  const zone = {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); },
    onDrop: (e: DragEvent) => { if (e.dataTransfer.files.length) { e.preventDefault(); add(e.dataTransfer.files); } },
    onPaste: (e: ClipboardEvent) => { if (e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files); } },
  };
  return { files, add, remove, clear, zone };
}

/** A paper-clip button that opens the file chooser. */
export function AttachButton({ onPick, disabled }: { onPick: (files: FileList | null) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn ghost icon" aria-label="Attach files" title="Attach files" disabled={disabled} onClick={() => input.current?.click()}><Icon name="clip" /></button>
      <input ref={input} type="file" multiple className="sr" tabIndex={-1} aria-hidden="true" onChange={(e) => { onPick(e.target.files); e.target.value = ''; }} />
    </>
  );
}

/** The chosen files, each with a button to take it out again. Pictures show a small preview. */
export function PickedFiles({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = files.map((f) => (PICTURE.test(f.type) ? URL.createObjectURL(f) : ''));
    setUrls(made);
    return () => made.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);
  if (!files.length) return null;
  return (
    <ul className="picked" aria-label="Files to send">
      {files.map((f, i) => (
        <li key={`${f.name}-${f.size}-${i}`}>
          {urls[i] ? <img src={urls[i]} alt="" /> : <span className="ficon"><Icon name="file" /></span>}
          <span className="trunc">{f.name}<br /><span className="small muted">{fileSize(f.size)}</span></span>
          <button type="button" className="btn ghost icon" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)}><Icon name="x" /></button>
        </li>
      ))}
    </ul>
  );
}

/** Files already sent with a comment or message: pictures as previews, sound with a player, other files as download links. */
export function SentFiles({ files, href }: { files: SentFile[]; href: (f: SentFile, inline?: boolean) => string }) {
  if (!files.length) return null;
  const pictures = files.filter((f) => PICTURE.test(f.mimeType));
  const sounds = files.filter((f) => SOUND.test(f.mimeType));
  const others = files.filter((f) => !PICTURE.test(f.mimeType) && !SOUND.test(f.mimeType));
  return (
    <div className="sent">
      {pictures.length > 0 && <div className="pics">{pictures.map((f) => <a key={f.id} href={href(f, true)} target="_blank" rel="noopener" title={f.fileName}><img src={href(f, true)} alt={f.fileName} loading="lazy" /></a>)}</div>}
      {sounds.map((f) => <Sound key={f.id} file={f} href={href} />)}
      {others.map((f) => <a key={f.id} className="fchip" href={href(f)} download={f.fileName}><Icon name="file" /><span className="trunc">{f.fileName}</span><span className="small muted num">{fileSize(f.size)}</span><Icon name="down" /></a>)}
    </div>
  );
}

/** A voice message or sound file. It is loaded when someone presses play, so a long conversation stays light. */
function Sound({ file, href }: { file: SentFile; href: (f: SentFile, inline?: boolean) => string }) {
  const { fail } = useUi();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const load = async () => {
    setBusy(true);
    try {
      const res = await fetch(href(file, true));
      if (!res.ok) throw new Error('not loaded');
      setUrl(URL.createObjectURL(await res.blob()));
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  if (url) return <audio className="sound" src={url} controls autoPlay aria-label={file.fileName} />;
  return (
    <span className="fchip">
      <button type="button" className="playbtn" aria-label={`Play ${file.fileName}`} disabled={busy} onClick={load}><Icon name="play" /></button>
      <span className="trunc">{file.fileName}</span><span className="small muted num">{fileSize(file.size)}</span>
      <a href={href(file)} download={file.fileName} aria-label={`Download ${file.fileName}`}><Icon name="down" /></a>
    </span>
  );
}

const EMOJI = ['😀', '😂', '😊', '😍', '🤔', '😅', '😎', '🙌', '👍', '👎', '👏', '🙏', '💪', '👀', '🎉', '🔥', '✅', '❌', '⚠️', '❤️', '💡', '🚀', '📌', '📎', '📅', '⏰', '🐛', '✨', '💯', '👋', '😢', '😮'];

/** A smile button that opens a small set of emoji. */
export function EmojiButton({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away); };
  }, [open]);
  return (
    <div className="emojibox" ref={box}>
      <button type="button" className="btn ghost icon" aria-label="Add an emoji" title="Add an emoji" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="smile" /></button>
      {open && <div className="emojis" role="menu">{EMOJI.map((e) => <button type="button" role="menuitem" key={e} onClick={() => { onPick(e); setOpen(false); }}>{e}</button>)}</div>}
    </div>
  );
}

/** Puts text where the cursor is in an input or text box, and keeps the cursor after it. */
export function insertAt(el: HTMLInputElement | HTMLTextAreaElement | null, text: string, set?: (value: string) => void) {
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const value = el.value.slice(0, start) + text + el.value.slice(end);
  if (set) set(value); else el.value = value;
  requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + text.length, start + text.length); });
}
