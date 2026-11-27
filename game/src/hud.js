// Glass-panel HUD top-left: score, distance m, lives as drawn feather icons, stage name, speed;
// combo popups, golden feather timer bar, stage banner transitions;
// title screen overlay text (Press Enter / click, controls hint) and game over overlay
// (CAUGHT 'The farmer got you! Roast pending...' or ESCAPED 'You made it to the woods!')
// with score/distance/best and restart hint; NO emoji, drawn shapes only.

import { PALETTE_RGB, MAX_LIVES, SHIELD_DURATION, STAGE_NAMES } from './config.js';
import { GAMEOVER_REASON } from './state.js';

export function createHUD(canvas, render) {
  const ctx = canvas.getContext('2d');

  // HUD state
  let comboPopup = null; // { x, y, text, life, maxLife }
  let stageBanner = null; // { text, life, maxLife, stage }
  let featherTimer = 0; // golden feather shield timer (0-1)
  let lastFeatherTimer = 0;

  // Cached text measurements
  const fontCache = new Map();

  function getFont(size, weight = 'normal') {
    const key = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
    if (!fontCache.has(key)) {
      fontCache.set(key, key);
    }
    return key;
  }

  function drawRoundedRect(x, y, w, h, r, fillStyle, strokeStyle) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawFeatherIcon(x, y, size, filled) {
    // Draw a feather shape as life indicator
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 20, size / 20);

    const colors = filled
      ? { main: PALETTE_RGB.hud.life, dark: PALETTE_RGB.hud.lifeLost }
      : { main: PALETTE_RGB.hud.lifeLost, dark: PALETTE_RGB.hud.lifeLost };

    // Quill
    ctx.fillStyle = rgbToString(colors.dark);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(2, -8);
    ctx.lineTo(2, 10);
    ctx.lineTo(-2, 10);
    ctx.lineTo(-2, -8);
    ctx.closePath();
    ctx.fill();

    // Barbs
    ctx.fillStyle = rgbToString(colors.main);
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      const yPos = -8 + t * 16;
      const halfWidth = Math.sin(t * Math.PI) * 8;

      // Left barb
      ctx.beginPath();
      ctx.moveTo(0, yPos);
      ctx.lineTo(-halfWidth, yPos - 2);
      ctx.lineTo(-halfWidth * 0.3, yPos + 2);
      ctx.closePath();
      ctx.fill();

      // Right barb
      ctx.beginPath();
      ctx.moveTo(0, yPos);
      ctx.lineTo(halfWidth, yPos - 2);
      ctx.lineTo(halfWidth * 0.3, yPos + 2);
      ctx.closePath();
      ctx.fill();
    }

    // Tip highlight
    if (filled) {
      ctx.fillStyle = 'rgba(255,240,168,0.8)';
      ctx.beginPath();
      ctx.arc(0, -10, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function rgbToString(rgb) {
    return `rgb(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])})`;
  }

  function rgbToStringAlpha(rgb, alpha) {
    return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${alpha})`;
  }

  function drawText(text, x, y, size, color, align = 'left', baseline = 'top', weight = 'normal') {
    ctx.font = getFont(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(text, x, y);
  }

  function drawTextStroke(text, x, y, size, color, strokeColor, align = 'left', weight = 'normal') {
    ctx.font = getFont(size, weight);
    ctx.fillStyle = color;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }

  // Main HUD draw (called after render)
  function draw(hudState) {
    const { score, distance, lives, stage, speed, cornCombo, shieldTime, bestScore, gameOverReason, state } = hudState;

    // Title screen: draw the title overlay instead of the HUD panel
    if (state === 0) {
      drawTitleOverlay(ctx, hudState);
      return;
    }

    const width = canvas.width;
    const height = canvas.height;

    // Responsive panel: max ~30% width, scales with viewport
    const panelMargin = Math.max(12, width * 0.02);
    const panelW = Math.min(300, width * 0.3);
    const panelX = panelMargin;
    const panelY = panelMargin;
    // Panel height scales with content
    const panelH = Math.max(140, height * 0.22);
    const panelR = Math.max(8, Math.min(12, width * 0.015));

    // Glass effect
    const grad = ctx.createLinearGradient(panelX, panelY, panelX, panelY + panelH);
    grad.addColorStop(0, 'rgba(29,15,8,0.7)');
    grad.addColorStop(0.5, 'rgba(29,15,8,0.55)');
    grad.addColorStop(1, 'rgba(29,15,8,0.7)');
    drawRoundedRect(panelX, panelY, panelW, panelH, panelR, grad, 'rgba(232,163,92,0.4)');

    let y = panelY + Math.max(10, height * 0.015);
    const lineH = Math.max(22, height * 0.03);
    const labelSize = Math.max(11, Math.min(14, width * 0.012));
    const valueSize = Math.max(22, Math.min(32, width * 0.025));
    const smallValueSize = Math.max(18, Math.min(24, width * 0.02));
    const featherSize = Math.max(16, Math.min(22, width * 0.018));

    // Score
    drawText('SCORE', panelX + Math.max(10, panelW * 0.06), y, labelSize, 'rgba(255,248,216,0.7)', 'left', 'top', '600');
    y += Math.max(14, height * 0.018);
    drawText(String(score), panelX + Math.max(10, panelW * 0.06), y, valueSize, '#fff8d8', 'left', 'top', 'bold');
    y += lineH;

    // Distance
    drawText('DISTANCE', panelX + Math.max(10, panelW * 0.06), y, labelSize, 'rgba(255,248,216,0.7)', 'left', 'top', '600');
    y += Math.max(14, height * 0.018);
    drawText(`${Math.floor(distance)}m`, panelX + Math.max(10, panelW * 0.06), y, smallValueSize, '#ffb347', 'left', 'top', 'bold');
    y += lineH;

    // Lives (feather icons)
    drawText('LIVES', panelX + Math.max(10, panelW * 0.06), y, labelSize, 'rgba(255,248,216,0.7)', 'left', 'top', '600');
    y += Math.max(14, height * 0.018);
    const featherGap = Math.max(4, featherSize * 0.25);
    const startX = panelX + Math.max(10, panelW * 0.06);
    for (let i = 0; i < MAX_LIVES; i++) {
      drawFeatherIcon(startX + i * (featherSize + featherGap), y + featherSize * 0.5, featherSize, i < lives);
    }
    y += featherSize + Math.max(6, height * 0.01);

    // Stage & Speed
    drawText(`${STAGE_NAMES[stage]}  •  ${Math.round(speed)} m/s`, panelX + Math.max(10, panelW * 0.06), y, Math.max(12, Math.min(16, width * 0.014)), '#e8a35c', 'left', 'top', '600');

    // Golden feather timer bar (top-right)
    if (shieldTime > 0) {
      featherTimer = shieldTime / SHIELD_DURATION;
    } else {
      featherTimer = 0;
    }

    if (featherTimer > 0 || lastFeatherTimer > 0) {
      const barW = Math.min(200, width * 0.2);
      const barH = Math.max(8, height * 0.012);
      const barX = width - barW - panelMargin;
      const barY = panelMargin;

      // Background
      drawRoundedRect(barX, barY, barW, barH, Math.max(4, barH * 0.5), 'rgba(29,15,8,0.6)', 'rgba(232,163,92,0.3)');

      // Fill
      const fillW = barW * featherTimer;
      if (fillW > 0) {
        const fillGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
        fillGrad.addColorStop(0, '#ffd86a');
        fillGrad.addColorStop(1, '#fff0a8');
        ctx.fillStyle = fillGrad;
        ctx.beginPath();
        const r = Math.max(4, barH * 0.5);
        ctx.moveTo(barX + r, barY);
        ctx.lineTo(barX + fillW - r, barY);
        ctx.lineTo(barX + fillW - r, barY + barH);
        ctx.lineTo(barX + r, barY + barH);
        ctx.closePath();
        ctx.fill();
      }

      // Label
      drawText('GOLDEN FEATHER', barX, barY - Math.max(10, height * 0.015), Math.max(10, Math.min(12, width * 0.01)), 'rgba(255,248,216,0.8)', 'right', 'bottom', '600');
    }
    lastFeatherTimer = featherTimer;

    // Combo popup
    if (comboPopup) {
      const age = (Date.now() - comboPopup.start) / 1000;
      const t = Math.min(1, age / comboPopup.duration);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const yOffset = -easeOut * Math.max(40, height * 0.05);
      const alpha = 1 - easeOut;

      if (t < 1) {
        drawTextStroke(
          comboPopup.text,
          comboPopup.x,
          comboPopup.y + yOffset,
          Math.max(22, Math.min(28, width * 0.02)),
          `rgba(255,216,106,${alpha})`,
          `rgba(29,15,8,${alpha * 0.8})`,
          'center',
          'bold'
        );
      } else {
        comboPopup = null;
      }
    }

    // Stage banner transition
    if (stageBanner) {
      const age = (Date.now() - stageBanner.start) / 1000;
      const t = Math.min(1, age / stageBanner.duration);
      const easeOut = 1 - Math.pow(1 - t, 3);
      const alpha = 1 - easeOut;

      if (t < 1) {
        const bannerW = Math.min(400, width * 0.7);
        const bannerH = Math.max(50, height * 0.07);
        const bannerX = (width - bannerW) / 2;
        const bannerY = panelY + panelH + Math.max(8, height * 0.01) + (1 - easeOut) * 40;

        const grad = ctx.createLinearGradient(bannerX, bannerY, bannerX, bannerY + bannerH);
        grad.addColorStop(0, `rgba(29,15,8,${0.9 * alpha})`);
        grad.addColorStop(1, `rgba(29,15,8,${0.7 * alpha})`);
        drawRoundedRect(bannerX, bannerY, bannerW, bannerH, Math.max(10, bannerH * 0.25), grad, `rgba(232,163,92,${0.6 * alpha})`);

        drawTextStroke(
          stageBanner.text,
          width / 2,
          bannerY + bannerH / 2,
          Math.max(24, Math.min(32, width * 0.025)),
          `rgba(255,248,216,${alpha})`,
          `rgba(29,15,8,${alpha * 0.8})`,
          'center',
          'bold'
        );
      } else {
        stageBanner = null;
      }
    }

    // Game over overlay on top of everything
    if (state === 2) {
      drawGameOverOverlay(ctx, hudState);
    }
  }

  // Trigger combo popup
  function showCombo(comboCount) {
    const width = canvas.width;
    comboPopup = {
      x: width / 2,
      y: Math.max(150, height * 0.2),
      text: `COMBO x${comboCount}! +${comboCount * 50}`,
      start: Date.now(),
      duration: 1.5,
    };
  }

  // Trigger stage banner
  function showStageBanner(stage) {
    stageBanner = {
      text: STAGE_NAMES[stage],
      start: Date.now(),
      duration: 2.0,
      stage,
    };
  }

  // Title screen overlay — draws big 'TURKEY RUN' logo with gradient, subtitle, controls hints
  function drawTitleOverlay(ctx, hudState) {
    const width = canvas.width;
    const height = canvas.height;
    const bestScore = hudState.bestScore || 0;
    const time = Date.now() / 1000;

    // Dark semi-transparent backdrop
    ctx.fillStyle = 'rgba(29,15,8,0.85)';
    ctx.fillRect(0, 0, width, height);

    // Center point
    const cx = width / 2;
    let cy = height * 0.3;

    // Small turkey silhouette next to logo (left side)
    drawTurkeySilhouette(ctx, cx - Math.max(120, width * 0.13), cy, Math.max(48, Math.min(70, width * 0.07)));

    // Big logo banner "TURKEY RUN" - large bold serif-ish text with dark outline and warm gradient fill
    const logoSize = Math.max(72, Math.min(90, width * 0.1));
    ctx.font = `bold ${logoSize}px Georgia, "Trebuchet MS", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Gradient fill for text
    const logoGrad = ctx.createLinearGradient(0, cy - logoSize, 0, cy + logoSize);
    logoGrad.addColorStop(0, '#fff8d8');
    logoGrad.addColorStop(0.35, '#ffd86a');
    logoGrad.addColorStop(0.65, '#e8a35c');
    logoGrad.addColorStop(1, '#c88a3a');

    // Drop shadow
    ctx.shadowColor = 'rgba(29,15,8,0.6)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 3;

    // Thick dark-brown outline (stroke first, then fill)
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1d0f08';
    ctx.strokeText('TURKEY RUN', cx, cy);
    ctx.fillStyle = logoGrad;
    ctx.fillText('TURKEY RUN', cx, cy);

    // Reset shadow
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    cy += logoSize * 1.2;

    // Subtitle "THE GREAT ESCAPE"
    const subSize = Math.max(24, Math.min(34, width * 0.038));
    ctx.font = `bold ${subSize}px Georgia, "Trebuchet MS", serif`;
    ctx.fillStyle = '#e8a35c';
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 2;
    ctx.strokeText('THE GREAT ESCAPE', cx, cy);
    ctx.fillText('THE GREAT ESCAPE', cx, cy);

    cy += subSize * 2.2;

    // Animated start prompt - pulsing alpha
    const promptSize = Math.max(20, Math.min(26, width * 0.028));
    ctx.font = `bold ${promptSize}px "Segoe UI", Arial, sans-serif`;
    const pulseAlpha = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.fillStyle = `rgba(255,248,216,${pulseAlpha})`;
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 2;
    ctx.strokeText('Press ENTER or Click to Start', cx, cy);
    ctx.fillText('Press ENTER or Click to Start', cx, cy);

    cy += promptSize * 2.5;

    // Controls hints
    const hintSize = Math.max(15, Math.min(20, width * 0.022));
    ctx.font = `${hintSize}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = 'rgba(255,248,216,0.85)';
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 1.5;

    const hints = [
      'Arrows / A D — Steer',
      'Space — Jump',
      'S — Duck',
      'M — Mute',
    ];

    for (const hint of hints) {
      ctx.strokeText(hint, cx, cy);
      ctx.fillText(hint, cx, cy);
      cy += hintSize * 1.5;
    }

    cy += hintSize * 1.5;

    // Best score
    ctx.font = `${hintSize}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = '#ffb347';
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 1.5;
    ctx.strokeText(`Best Score: ${bestScore}`, cx, cy);
    ctx.fillText(`Best Score: ${bestScore}`, cx, cy);
  }

  // Draw a small turkey silhouette for title screen
  function drawTurkeySilhouette(ctx, cx, cy, size) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 60; // scale factor

    // Body
    ctx.fillStyle = '#1d0f08';
    ctx.beginPath();
    ctx.ellipse(0, 0, 30 * s, 22 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.beginPath();
    ctx.ellipse(32 * s, -18 * s, 14 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.beginPath();
    ctx.moveTo(44 * s, -18 * s);
    ctx.lineTo(52 * s, -16 * s);
    ctx.lineTo(44 * s, -14 * s);
    ctx.closePath();
    ctx.fill();

    // Tail fan (3 feathers)
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-30 * s, 0);
      ctx.lineTo(-42 * s, i * 10 * s);
      ctx.lineTo(-38 * s, i * 8 * s);
      ctx.closePath();
      ctx.fill();
    }

    // Wing (single curve)
    ctx.beginPath();
    ctx.moveTo(-8 * s, -5 * s);
    ctx.quadraticCurveTo(-20 * s, -10 * s, -12 * s, 10 * s);
    ctx.quadraticCurveTo(-5 * s, 5 * s, -8 * s, -5 * s);
    ctx.fill();

    // Legs (2 simple lines)
    ctx.lineWidth = Math.max(2, 3 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8 * s, 22 * s);
    ctx.lineTo(-10 * s, 38 * s);
    ctx.moveTo(4 * s, 22 * s);
    ctx.lineTo(6 * s, 38 * s);
    ctx.stroke();

    ctx.restore();
  }

  // Game over overlay — big CAUGHT! or ESCAPED! banner with final stats
  function drawGameOverOverlay(ctx, hudState) {
    const width = canvas.width;
    const height = canvas.height;
    const reason = hudState.gameOverReason;
    const score = hudState.score || 0;
    const distance = hudState.distance || 0;
    const bestScore = hudState.bestScore || 0;

    // Dark semi-transparent backdrop
    ctx.fillStyle = 'rgba(29,15,8,0.9)';
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    let cy = height * 0.3;

    // Big result banner
    const bannerSize = Math.max(56, Math.min(72, width * 0.08));
    ctx.font = `bold ${bannerSize}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const isCaught = reason === 0; // GAMEOVER_REASON.CAUGHT = 0
    const resultText = isCaught ? 'CAUGHT!' : 'ESCAPED!';
    const resultColor = isCaught ? '#c83a2a' : '#5a9e3e';
    const resultGlow = isCaught ? '#ff6a4a' : '#8ae86a';

    // Glow effect behind text
    ctx.shadowColor = resultGlow;
    ctx.shadowBlur = 20;
    ctx.fillStyle = resultColor;
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 3;
    ctx.strokeText(resultText, cx, cy);
    ctx.fillText(resultText, cx, cy);

    // Reset shadow
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    cy += bannerSize * 1.5;

    // Subtitle
    const subSize = Math.max(20, Math.min(28, width * 0.03));
    ctx.font = `${subSize}px Georgia, "Times New Roman", serif`;
    const subText = isCaught ? "The farmer got you! Roast pending..." : "You made it to the woods!";
    ctx.fillStyle = '#e8a35c';
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 2;
    ctx.strokeText(subText, cx, cy);
    ctx.fillText(subText, cx, cy);

    cy += subSize * 2;

    // Stats panel
    const statSize = Math.max(18, Math.min(24, width * 0.025));
    ctx.font = `${statSize}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = '#fff8d8';
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 1.5;

    const stats = [
      `Score: ${score}`,
      `Distance: ${Math.floor(distance)}m`,
      `Best: ${bestScore}`,
    ];

    for (const stat of stats) {
      ctx.strokeText(stat, cx, cy);
      ctx.fillText(stat, cx, cy);
      cy += statSize * 1.5;
    }

    cy += statSize;

    // Restart prompt
    const promptSize = Math.max(18, Math.min(24, width * 0.025));
    ctx.font = `bold ${promptSize}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = '#ffd86a';
    ctx.strokeStyle = '#1d0f08';
    ctx.lineWidth = 2;
    ctx.strokeText('Press ENTER to Restart', cx, cy);
    ctx.fillText('Press ENTER to Restart', cx, cy);
  }

  function update(dt) {
    // Any per-frame updates
  }

  return {
    draw,
    showCombo,
    showStageBanner,
    update,
    drawTitleOverlay,
    drawGameOverOverlay,
  };
}