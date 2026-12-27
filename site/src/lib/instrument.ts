// Sample player for the instrument block: sample → ADSR → dry + reverb → out.

// ── sound settings (times in seconds, levels 0–1) ──
const ADSR = { attack: 0.02, decay: 0.1, sustain: 0.85, release: 0.2 };
const REVERB = { seconds: 1.6, falloff: 3, level: 0.7 };
const VOLUME = 0.5;
/** a quick tap still sounds at least this long */
const MIN_NOTE = 0.12;

let ctx: AudioContext | undefined;
let out: GainNode;

// Browsers only allow sound after a key press or tap, so this runs on the first note.
function audio() {
  if (!ctx) {
    // iOS: play even when the ringer switch is on silent
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';

    ctx = new AudioContext({ latencyHint: 'interactive' });
    out = new GainNode(ctx, { gain: VOLUME });
    out.connect(ctx.destination);

    // reverb: stereo noise that fades out, used as the "room"
    const length = Math.round(REVERB.seconds * ctx.sampleRate);
    const room = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = room.getChannelData(c);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** REVERB.falloff;
    }
    out
      .connect(new ConvolverNode(ctx, { buffer: room }))
      .connect(new GainNode(ctx, { gain: REVERB.level }))
      .connect(ctx.destination);
  }
  if (ctx.state !== 'running') void ctx.resume();
  return ctx;
}

/** Starts a note; returns the function that lets it go. */
function play(buffer: AudioBuffer) {
  const ac = audio();
  const start = ac.currentTime;
  const src = new AudioBufferSourceNode(ac, { buffer });
  const env = new GainNode(ac, { gain: 0 });
  // setTargetAtTime closes ~95% of the gap in 3 time constants, hence the / 3
  env.gain.setTargetAtTime(1, start, ADSR.attack / 3);
  env.gain.setTargetAtTime(ADSR.sustain, start + ADSR.attack, ADSR.decay / 3);
  src.connect(env).connect(out);
  src.start(start);
  return () => {
    const end = Math.max(ac.currentTime, start + MIN_NOTE);
    env.gain.cancelScheduledValues(end);
    env.gain.setTargetAtTime(0, end, ADSR.release / 3);
    src.stop(end + ADSR.release * 3);
  };
}

async function load(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  // an offline context can decode before the visitor has pressed anything
  return new OfflineAudioContext(1, 1, 44100).decodeAudioData(await res.arrayBuffer());
}

function setup(root: HTMLElement) {
  const held = new Map<string, () => void>();
  const samples = new Map<string, AudioBuffer>();
  const buttons = new Map<string, HTMLButtonElement>();

  const release = (note: string) => {
    held.get(note)?.();
    held.delete(note);
    buttons.get(note)?.classList.remove('on');
  };
  const press = (note: string) => {
    const buffer = samples.get(note);
    if (!buffer) return;
    release(note);
    held.set(note, play(buffer));
    buttons.get(note)!.classList.add('on');
  };

  root.querySelectorAll<HTMLButtonElement>('[data-note]').forEach((btn) => {
    const note = btn.dataset.note!;
    buttons.set(note, btn);
    load(`/sounds/${root.dataset.instrument}/${note}.wav`).then(
      (buffer) => samples.set(note, buffer),
      (err) => { btn.disabled = true; console.warn('instrument:', err); },
    );
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      btn.setPointerCapture(e.pointerId);
      press(note);
    });
    btn.addEventListener('pointerup', () => {
      if (ctx) audio(); // touch: sound is only allowed once the finger lifts the first time
      release(note);
    });
    btn.addEventListener('pointercancel', () => release(note));
    // Enter / Space / screen readers: a click without a pointer
    btn.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      press(note);
      setTimeout(() => release(note), 500);
    });
  });

  return { press, release, releaseAll: () => [...held.keys()].forEach(release) };
}

// The number keys play the first instrument on the page.
const [first] = [...document.querySelectorAll<HTMLElement>('[data-instrument]')].map(setup);
if (first) {
  // e.code: the number row also works on layouts where digits need Shift (e.g. French)
  const noteOf = (e: KeyboardEvent) =>
    /^Digit([1-9])$/.exec(e.code)?.[1] ?? (/^[1-9]$/.test(e.key) ? e.key : undefined);

  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as Element).closest?.('input, textarea, select, [contenteditable]')) return;
    const note = noteOf(e);
    if (note) first.press(note);
  });
  addEventListener('keyup', (e) => {
    const note = noteOf(e);
    if (note) first.release(note);
  });
  // no stuck notes when the window loses focus mid-note
  addEventListener('blur', first.releaseAll);
}
