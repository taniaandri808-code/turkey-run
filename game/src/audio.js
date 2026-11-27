// WebAudio procedural audio: corn pling, hit thud, jump whoosh, tractor rumble, title jingle, mute toggle

export function createAudio() {
  let audioContext = null;
  let isMuted = false;
  let masterGain = null;
  let tractorOsc = null;
  let tractorGain = null;
  let tractorFilter = null;
  let isTractorPlaying = false;

  // Lazy AudioContext creation on first user gesture
  function ensureContext() {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioContext.createGain();
      masterGain.connect(audioContext.destination);
      masterGain.gain.value = 0.7;
    }
    // Resume if suspended (browser autoplay policy)
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }
    return audioContext;
  }

  function setMuted(muted) {
    isMuted = muted;
    if (masterGain) {
      masterGain.gain.value = muted ? 0 : 0.7;
    }
  }

  function toggleMute() {
    setMuted(!isMuted);
    return isMuted;
  }

  function isMutedState() {
    return isMuted;
  }

  // --- CORN PLING (bright, short, ascending) ---
  function playCornPling(combo = 0) {
    if (isMuted) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    // Combo affects pitch - higher combo = higher pitch
    const baseFreq = 880 + combo * 110; // A5 + combo semitones
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 2, now + 0.15);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  // --- HIT THUD (low, percussive, noise + sine) ---
  function playHitThud(intensity = 1) {
    if (isMuted) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    // Noise component
    const bufferSize = ctx.sampleRate * 0.15;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      noiseData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2);
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    const noiseGain = ctx.createGain();
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 200;
    noiseFilter.Q.value = 1;

    noiseGain.gain.setValueAtTime(0.4 * intensity, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGain);
    noiseSource.start(now);

    // Low sine thump
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(60, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.1);

    oscGain.gain.setValueAtTime(0.5 * intensity, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(oscGain);
    oscGain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // --- JUMP WHOOSH (rising/falling pitch, filtered noise) ---
  function playJumpWhoosh() {
    if (isMuted) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    // Wind noise
    const bufferSize = ctx.sampleRate * 0.4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      noiseData[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * 0.5;
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    const noiseGain = ctx.createGain();
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(800, now);
    noiseFilter.frequency.exponentialRampToValueAtTime(2000, now + 0.1);
    noiseFilter.frequency.exponentialRampToValueAtTime(400, now + 0.35);
    noiseFilter.Q.value = 3;

    noiseGain.gain.setValueAtTime(0.2, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGain);
    noiseSource.start(now);

    // Pitch sweep
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.15);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.4);

    oscGain.gain.setValueAtTime(0.1, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc.connect(oscGain);
    oscGain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  // --- TRACTOR RUMBLE LOOP (low drone with rhythmic pulse) ---
  function startTractorRumble(speed = 1) {
    if (isMuted || isTractorPlaying) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    isTractorPlaying = true;

    // Fundamental drone
    tractorOsc = ctx.createOscillator();
    tractorGain = ctx.createGain();
    tractorFilter = ctx.createBiquadFilter();

    tractorOsc.type = 'sawtooth';
    tractorOsc.frequency.value = 55 * speed; // A1 * speed

    tractorFilter.type = 'lowpass';
    tractorFilter.frequency.value = 120;
    tractorFilter.Q.value = 2;

    tractorGain.gain.value = 0.15;

    // Pulse modulation (engine chug)
    const pulseOsc = ctx.createOscillator();
    const pulseGain = ctx.createGain();
    pulseOsc.type = 'square';
    pulseOsc.frequency.value = 8 * speed; // 8 Hz chug
    pulseGain.gain.value = 0.3;

    pulseOsc.connect(pulseGain);
    pulseGain.connect(tractorGain.gain); // Modulate gain

    tractorOsc.connect(tractorFilter);
    tractorFilter.connect(tractorGain);
    tractorGain.connect(masterGain);

    tractorOsc.start(now);
    pulseOsc.start(now);
  }

  function updateTractorRumble(speed = 1) {
    if (!isTractorPlaying || !tractorOsc) return;
    tractorOsc.frequency.setTargetAtTime(55 * speed, tractorOsc.context.currentTime, 0.1);
    if (tractorFilter) {
      tractorFilter.frequency.setTargetAtTime(100 + speed * 30, tractorFilter.context.currentTime, 0.1);
    }
  }

  function stopTractorRumble() {
    if (!isTractorPlaying) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    if (tractorGain) {
      tractorGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    }
    if (tractorOsc) {
      tractorOsc.stop(now + 0.35);
      tractorOsc = null;
    }
    tractorGain = null;
    tractorFilter = null;
    isTractorPlaying = false;
  }

  function setTractorSpeed(speed) {
    updateTractorRumble(speed);
  }

  // --- TITLE JINGLE (cheerful 5-note motif) ---
  function playTitleJingle() {
    if (isMuted) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    // Notes: E5, G5, A5, B5, E6 (pentatonic major)
    const notes = [659.25, 783.99, 880.00, 987.77, 1318.51];
    const durations = [0.15, 0.15, 0.15, 0.15, 0.4];
    const delays = [0, 0.15, 0.3, 0.45, 0.6];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.value = freq;

      filter.type = 'lowpass';
      filter.frequency.value = 3000;
      filter.Q.value = 1;

      const noteTime = now + delays[i];
      const dur = durations[i];

      gain.gain.setValueAtTime(0, noteTime);
      gain.gain.linearRampToValueAtTime(0.25, noteTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);

      osc.start(noteTime);
      osc.stop(noteTime + dur + 0.05);
    });

    // Add a subtle chord at the end
    setTimeout(() => {
      if (isMuted) return;
      const chordCtx = ensureContext();
      const chordNow = chordCtx.currentTime;
      const chordNotes = [659.25, 880.00, 1318.51]; // E5, A5, E6
      chordNotes.forEach(freq => {
        const osc = chordCtx.createOscillator();
        const gain = chordCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.15, chordNow);
        gain.gain.exponentialRampToValueAtTime(0.001, chordNow + 1.5);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(chordNow);
        osc.stop(chordNow + 1.6);
      });
    }, 700);
  }

  // --- GAME OVER SOUND (descending minor) ---
  function playGameOver(won = false) {
    if (isMuted) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    if (won) {
      // Victory fanfare (ascending major)
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = freq;
        const t = now + i * 0.12;
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.35);
      });
    } else {
      // Defeat (descending minor)
      const notes = [440.00, 392.00, 349.23, 329.63]; // A4, G4, F4, E4
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        const t = now + i * 0.15;
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    }
  }

  // --- SHIELD ACTIVATION (magical shimmer) ---
  function playShieldActivate() {
    if (isMuted) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    // Ascending chime cluster
    for (let i = 0; i < 8; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1000 + i * 150;
      const t = now + i * 0.03;
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.6);
    }
  }

  // --- FEATHER PICKUP (sparkly high chime) ---
  function playFeatherPickup() {
    if (isMuted) return;
    const ctx = ensureContext();
    const now = ctx.currentTime;

    // Two octaves
    [1760, 3520].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = now + i * 0.05;
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  // Cleanup
  function destroy() {
    stopTractorRumble();
    if (audioContext) {
      audioContext.close();
      audioContext = null;
      masterGain = null;
    }
  }

  return {
    // Core
    ensureContext,
    setMuted,
    toggleMute,
    isMuted: isMutedState,
    destroy,

    // SFX
    playCornPling,
    playHitThud,
    playJumpWhoosh,
    playTitleJingle,
    playGameOver,
    playShieldActivate,
    playFeatherPickup,

    // Tractor loop
    startTractorRumble,
    stopTractorRumble,
    setTractorSpeed,
  };
}