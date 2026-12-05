import { COLORS, FONT_FAMILY } from './Tokens.js';

export function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawPanel(ctx, x, y, w, h, opts = {}) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, opts.radius ?? 14);
  ctx.fillStyle = opts.fill ?? COLORS.bgInkPanel;
  ctx.fill();
  if (opts.stroke !== false) {
    ctx.lineWidth = opts.lineWidth ?? 1;
    ctx.strokeStyle = opts.stroke ?? COLORS.borderJade;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawButton(ctx, rect, label, opts = {}) {
  const { x, y, w, h } = rect;
  const radius = opts.radius ?? 12;
  const disabled = !!opts.disabled;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);

  if (opts.variant === 'gold') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#F59E0B');
    g.addColorStop(1, '#D97706');
    ctx.fillStyle = disabled ? '#334155' : g;
  } else if (opts.variant === 'jade') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#10B981');
    g.addColorStop(1, '#059669');
    ctx.fillStyle = disabled ? '#334155' : g;
  } else if (opts.variant === 'crimson') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#EF4444');
    g.addColorStop(1, '#B91C1C');
    ctx.fillStyle = disabled ? '#334155' : g;
  } else {
    ctx.fillStyle = opts.fill ?? COLORS.bgInkElevated;
  }
  ctx.fill();

  if (opts.pulse && !disabled) {
    const p = 0.5 + 0.5 * Math.sin((opts.time ?? 0) * 6);
    ctx.lineWidth = 2;
    ctx.strokeStyle = opts.variant === 'gold'
      ? `rgba(253, 230, 138, ${0.45 + 0.45 * p})`
      : `rgba(52, 211, 153, ${0.45 + 0.45 * p})`;
    ctx.stroke();
  } else if (opts.stroke !== false) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = opts.stroke ?? COLORS.borderJade;
    ctx.stroke();
  }

  ctx.fillStyle = disabled
    ? COLORS.textMuted
    : (opts.variant === 'jade' || opts.variant === 'gold' ? '#061014' : COLORS.textPrimary);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = opts.fontSize ?? 15;
  ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
  if (opts.subLabel) {
    ctx.fillText(label, x + w / 2, y + h * 0.4);
    ctx.font = `600 11px ${FONT_FAMILY}`;
    ctx.fillStyle = disabled ? COLORS.textMuted : 'rgba(6, 16, 20, 0.8)';
    ctx.fillText(opts.subLabel, x + w / 2, y + h * 0.74);
  } else {
    ctx.fillText(label, x + w / 2, y + h / 2);
  }
  ctx.restore();
}

export function hitTest(rect, pt) {
  if (!rect || !pt) return false;
  return pt.x >= rect.x && pt.x <= rect.x + rect.w && pt.y >= rect.y && pt.y <= rect.y + rect.h;
}

/**
 * Draws the zero-text 0.4s animated hand-pointer hint (pulse ring + pointer).
 * Supports both static bounce (tap target) and slide (fromPos -> toPos).
 */
export function drawHandPointer(ctx, time, fromPos, toPos = null, badgeText = null) {
  const pulse = (time * 1.4) % 1;
  let px = fromPos.x;
  let py = fromPos.y;

  if (toPos) {
    const cycle = (time * 0.85) % 1;
    const ease = cycle < 0.7 ? (1 - Math.cos((cycle / 0.7) * Math.PI)) / 2 : 1;
    px = fromPos.x + (toPos.x - fromPos.x) * ease;
    py = fromPos.y + (toPos.y - fromPos.y) * ease;

    // Dashed guide arc
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fromPos.x, fromPos.y);
    ctx.quadraticCurveTo(
      (fromPos.x + toPos.x) / 2,
      Math.min(fromPos.y, toPos.y) - 34,
      toPos.x,
      toPos.y
    );
    ctx.stroke();
    ctx.restore();

    // Target pulse ring
    ctx.save();
    ctx.strokeStyle = `rgba(16, 185, 129, ${1 - pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(toPos.x, toPos.y, 12 + pulse * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    // Bounce tap animation
    const bounce = Math.abs(Math.sin(time * 4.5)) * 8;
    py = fromPos.y - bounce;
    ctx.save();
    ctx.strokeStyle = `rgba(16, 185, 129, ${1 - pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(fromPos.x, fromPos.y, 10 + pulse * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Hand icon (drawn cleanly so it renders identically on WeChat & Web)
  ctx.save();
  ctx.translate(px + 4, py + 12);
  ctx.font = `26px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 6;
  ctx.fillText('👆', 0, 0);
  ctx.restore();

  if (badgeText) {
    ctx.save();
    const bw = badgeText.length * 13 + 18;
    const bx = Math.min(378 - bw, Math.max(12, px - bw / 2));
    const by = Math.max(134, py - 34);
    roundRectPath(ctx, bx, by, bw, 22, 11);
    ctx.fillStyle = 'rgba(11, 16, 27, 0.9)';
    ctx.fill();
    ctx.strokeStyle = COLORS.jadeSpirit;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLORS.jadeBright;
    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, bx + bw / 2, by + 11);
    ctx.restore();
  }
}

export function drawMicroBadge(ctx, x, y, text, color = COLORS.amberCore) {
  ctx.save();
  const w = text.length * 11 + 20;
  roundRectPath(ctx, x - w / 2, y - 12, w, 24, 12);
  ctx.fillStyle = 'rgba(11, 16, 27, 0.88)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = `700 12px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}
