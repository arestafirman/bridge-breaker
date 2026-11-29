// Bridge Breaker — procedural sound: every effect is synthesised with WebAudio
// oscillators and filtered noise, so the game needs no audio file and stays fully
// offline. The context is created on the first user gesture; before that the game
// is silent, and the M key (or the HUD button) mutes everything.

/** All the sounds the game makes, each one a small synthesis recipe. */
export function createAudio() {
  let ctx = null;
  let muted = false;
  let creakOsc = null;
  let creakGain = null;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext ?? window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(g).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  function noise(dur, gain, filterFreq, type = 'lowpass') {
    const ac = ensure();
    if (!ac || muted) return;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(filter).connect(g).connect(ac.destination);
    src.start();
  }

  return {
    get muted() {
      return muted;
    },
    /** Create/resume the context after a user gesture. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopCreak();
      return muted;
    },
    /** A soft click for toolbar picks. */
    click() {
      tone(660, 0.06, 'sine', 0.12);
    },
    /** A woody thunk when a member is placed. */
    place() {
      tone(180, 0.12, 'triangle', 0.25, 90);
      noise(0.08, 0.12, 900);
    },
    /** A sharp crack when a member snaps. */
    snap() {
      noise(0.16, 0.5, 2400, 'highpass');
      tone(140, 0.18, 'sawtooth', 0.2, 55);
    },
    /** A low rumble while the bridge collapses. */
    rumble() {
      noise(0.9, 0.4, 220);
    },
    /** A short happy arpeggio when the truck makes it across. */
    fanfare() {
      [523, 659, 784, 1047].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.22, 'triangle', 0.22), i * 110);
      });
    },
    /** A sad two-note fall when the test fails. */
    fail() {
      tone(330, 0.3, 'triangle', 0.22, 220);
      setTimeout(() => tone(220, 0.45, 'triangle', 0.22, 130), 220);
    },
    /**
     * A groaning creak that follows the hottest member's stress: call every frame
     * with 0..1 while a test runs, 0 to silence it.
     */
    creak(level) {
      if (muted) return;
      const ac = ensure();
      if (!ac) return;
      if (level <= 0.05) {
        this.stopCreak();
        return;
      }
      if (!creakOsc) {
        creakOsc = ac.createOscillator();
        creakGain = ac.createGain();
        creakOsc.type = 'sawtooth';
        creakOsc.frequency.value = 70;
        creakGain.gain.value = 0;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 320;
        filter.Q.value = 6;
        creakOsc.connect(filter).connect(creakGain).connect(ac.destination);
        creakOsc.start();
      }
      creakOsc.frequency.setTargetAtTime(55 + level * 60, ac.currentTime, 0.1);
      creakGain.gain.setTargetAtTime(level * 0.07, ac.currentTime, 0.1);
    },
    stopCreak() {
      if (creakOsc) {
        try {
          creakOsc.stop();
        } catch {
          // Already stopped.
        }
        creakOsc = null;
        creakGain = null;
      }
    },
  };
}
