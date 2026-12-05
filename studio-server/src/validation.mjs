import { randomUUID } from 'node:crypto';

export const ALLOWED_GAMES = Object.freeze(['storage-rogue', 'alchemy-sort', 'arena']);
export const ALLOWED_PROTOTYPES = Object.freeze(['storage-rogue', 'alchemy-sort']);
export const ALLOWED_ROLES = Object.freeze(['player', 'tester', 'founder', 'critic', 'anonymous', 'dev']);
export const ALLOWED_PLATFORMS = Object.freeze(['web', 'wechat', 'douyin', 'mobile', 'desktop', 'unknown']);
export const ALLOWED_EVENT_TYPES = Object.freeze([
  'click',
  'game_launch',
  'level_start',
  'level_complete',
  'level_fail',
  'ad_prompt_shown',
  'ad_watched',
  'session_duration',
  'session_end'
]);

const GAME_SET = new Set(ALLOWED_GAMES);
const PROTOTYPE_SET = new Set(ALLOWED_PROTOTYPES);
const ROLE_SET = new Set(ALLOWED_ROLES);
const PLATFORM_SET = new Set(ALLOWED_PLATFORMS);
const EVENT_TYPE_SET = new Set(ALLOWED_EVENT_TYPES);

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/g;

/**
 * Validation error carrying HTTP status code.
 */
export class ValidationError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = statusCode;
  }
}

function assertPlainObject(value, label = 'payload') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${label} must be a JSON object`);
  }
}

function assertAllowedKeys(obj, allowedSet) {
  for (const key of Object.keys(obj)) {
    if (!allowedSet.has(key)) {
      throw new ValidationError(`Unknown field: ${key}`);
    }
  }
}

function readOptionalString(value, field, maxLen, { allowEmpty = false, normalizeWhitespace = false } = {}) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} must be a string`);
  }
  let cleaned = value.replace(CONTROL_CHAR_RE, normalizeWhitespace ? ' ' : '').trim();
  if (!allowEmpty && cleaned.length === 0) {
    throw new ValidationError(`${field} must not be empty`);
  }
  if (cleaned.length > maxLen) {
    throw new ValidationError(`${field} exceeds max length of ${maxLen}`);
  }
  return cleaned;
}

function readRequiredString(value, field, maxLen) {
  const str = readOptionalString(value, field, maxLen, { allowEmpty: false });
  if (str === undefined) {
    throw new ValidationError(`${field} is required`);
  }
  return str;
}

function readOptionalInt(value, field, min, max) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new ValidationError(`${field} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function readOptionalDurationMs(value, field) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 86_400_000) {
    throw new ValidationError(`${field} must be a finite number between 0 and 86400000`);
  }
  return Math.round(value);
}

function readOptionalBoolean(value, field) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') {
    throw new ValidationError(`${field} must be a boolean`);
  }
  return value;
}

const REGISTER_KEYS = new Set([
  'sessionId',
  'session_id',
  'role',
  'channel',
  'platform',
  'game',
  'prototype',
  'locale',
  'clientVersion',
  'client_version'
]);

/**
 * Validates a player/session registration payload.
 */
export function validateRegistration(body, nowIso = new Date().toISOString()) {
  assertPlainObject(body);
  assertAllowedKeys(body, REGISTER_KEYS);

  const rawSessionId = body.sessionId ?? body.session_id;
  const sessionId = rawSessionId !== undefined
    ? readRequiredString(rawSessionId, 'sessionId', 128)
    : randomUUID();

  const role = readOptionalString(body.role, 'role', 32) ?? 'player';
  if (!ROLE_SET.has(role)) {
    throw new ValidationError(`role must be one of: ${ALLOWED_ROLES.join(', ')}`);
  }

  const channel = readOptionalString(body.channel, 'channel', 64) ?? 'h5';
  const platform = readOptionalString(body.platform, 'platform', 32) ?? 'web';
  if (!PLATFORM_SET.has(platform)) {
    throw new ValidationError(`platform must be one of: ${ALLOWED_PLATFORMS.join(', ')}`);
  }

  const rawGame = body.game ?? body.prototype;
  const game = readOptionalString(rawGame, 'game', 32);
  if (game !== undefined && !GAME_SET.has(game)) {
    throw new ValidationError(`game must be one of: ${ALLOWED_GAMES.join(', ')}`);
  }

  const locale = readOptionalString(body.locale, 'locale', 16);
  const clientVersion = readOptionalString(body.clientVersion ?? body.client_version, 'clientVersion', 32);

  return {
    id: randomUUID(),
    sessionId,
    role,
    channel,
    platform,
    ...(game ? { game } : {}),
    ...(locale ? { locale } : {}),
    ...(clientVersion ? { clientVersion } : {}),
    createdAt: nowIso
  };
}

const EVENT_KEYS = new Set([
  'eventType',
  'event_type',
  'sessionId',
  'session_id',
  'game',
  'prototype',
  'level',
  'button',
  'target',
  'adPlacement',
  'ad_placement',
  'adReason',
  'ad_reason',
  'sessionDurationMs',
  'session_duration_ms',
  'durationMs',
  'duration_ms',
  'moves',
  'won',
  'assistedByAd',
  'assisted_by_ad',
  'channel',
  'clientTs',
  'ts'
]);

const LEVEL_REQUIRED_EVENTS = new Set(['level_start', 'level_complete', 'level_fail']);
const GAME_REQUIRED_EVENTS = new Set(['game_launch', 'level_start', 'level_complete', 'level_fail']);

/**
 * Validates a telemetry event payload.
 */
export function validateEvent(body, nowIso = new Date().toISOString()) {
  assertPlainObject(body);
  assertAllowedKeys(body, EVENT_KEYS);

  const eventType = readRequiredString(body.eventType ?? body.event_type, 'eventType', 32);
  if (!EVENT_TYPE_SET.has(eventType)) {
    throw new ValidationError(`eventType must be one of: ${ALLOWED_EVENT_TYPES.join(', ')}`);
  }

  const sessionId = readRequiredString(body.sessionId ?? body.session_id, 'sessionId', 128);

  const rawGame = body.game ?? body.prototype;
  let game = readOptionalString(rawGame, 'game', 32);
  if (GAME_REQUIRED_EVENTS.has(eventType) && game === undefined) {
    throw new ValidationError(`game is required for ${eventType}`);
  }
  if (game === undefined) {
    game = 'arena';
  }
  if (!GAME_SET.has(game)) {
    throw new ValidationError(`game must be one of: ${ALLOWED_GAMES.join(', ')}`);
  }

  const level = readOptionalInt(body.level, 'level', 1, 100);
  if (LEVEL_REQUIRED_EVENTS.has(eventType) && level === undefined) {
    throw new ValidationError(`level is required for ${eventType}`);
  }

  const button = readOptionalString(body.button ?? body.target, 'button', 64);
  if (eventType === 'click' && button === undefined) {
    throw new ValidationError('button is required for click events');
  }

  const adPlacement = readOptionalString(
    body.adPlacement ?? body.ad_placement ?? body.adReason ?? body.ad_reason,
    'adPlacement',
    64
  );

  const sessionDurationMs = readOptionalDurationMs(
    body.sessionDurationMs ?? body.session_duration_ms,
    'session_duration_ms'
  );
  if (eventType === 'session_duration' && sessionDurationMs === undefined) {
    throw new ValidationError('session_duration_ms is required for session_duration events');
  }

  const durationMs = readOptionalDurationMs(body.durationMs ?? body.duration_ms, 'durationMs');
  const moves = readOptionalInt(body.moves, 'moves', 0, 10_000);
  const won = readOptionalBoolean(body.won, 'won');
  const assistedByAd = readOptionalBoolean(body.assistedByAd ?? body.assisted_by_ad, 'assistedByAd');
  const channel = readOptionalString(body.channel, 'channel', 64);

  const rawClientTs = body.clientTs ?? body.ts;
  let clientTs;
  if (rawClientTs !== undefined && rawClientTs !== null) {
    if (typeof rawClientTs !== 'string' && typeof rawClientTs !== 'number') {
      throw new ValidationError('clientTs must be an ISO string or epoch number');
    }
    clientTs = String(rawClientTs).slice(0, 40);
  }

  return {
    id: randomUUID(),
    eventType,
    sessionId,
    game,
    ...(level !== undefined ? { level } : {}),
    ...(button !== undefined ? { button } : {}),
    ...(adPlacement !== undefined ? { adPlacement } : {}),
    ...(sessionDurationMs !== undefined ? { sessionDurationMs } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
    ...(moves !== undefined ? { moves } : {}),
    ...(won !== undefined ? { won } : {}),
    ...(assistedByAd !== undefined ? { assistedByAd } : {}),
    ...(channel !== undefined ? { channel } : {}),
    ...(clientTs !== undefined ? { clientTs } : {}),
    createdAt: nowIso
  };
}

const FEEDBACK_KEYS = new Set([
  'sessionId',
  'session_id',
  'prototype',
  'game',
  'rating',
  'level',
  'comment',
  'tags',
  'channel'
]);

/**
 * Validates a structured 1-tap player feedback submission.
 */
export function validateFeedback(body, nowIso = new Date().toISOString()) {
  assertPlainObject(body);
  assertAllowedKeys(body, FEEDBACK_KEYS);

  const sessionId = readRequiredString(body.sessionId ?? body.session_id, 'sessionId', 128);
  const prototype = readRequiredString(body.prototype ?? body.game, 'prototype', 32);
  if (!PROTOTYPE_SET.has(prototype)) {
    throw new ValidationError(`prototype must be one of: ${ALLOWED_PROTOTYPES.join(', ')}`);
  }

  const rating = readOptionalInt(body.rating, 'rating', 1, 5);
  if (rating === undefined) {
    throw new ValidationError('rating is required and must be an integer between 1 and 5');
  }

  const level = readOptionalInt(body.level, 'level', 1, 100) ?? null;
  const comment = readOptionalString(body.comment, 'comment', 500, {
    allowEmpty: true,
    normalizeWhitespace: true
  }) ?? '';

  let tags = [];
  if (body.tags !== undefined && body.tags !== null) {
    if (!Array.isArray(body.tags) || body.tags.length > 5) {
      throw new ValidationError('tags must be an array of at most 5 strings');
    }
    tags = body.tags.map((item, idx) => readRequiredString(item, `tags[${idx}]`, 32));
  }

  const channel = readOptionalString(body.channel, 'channel', 64);

  return {
    id: randomUUID(),
    sessionId,
    prototype,
    rating,
    level,
    comment,
    tags,
    ...(channel !== undefined ? { channel } : {}),
    createdAt: nowIso
  };
}
