import { createHash } from 'node:crypto';

// A bounded, advisory detector; never an authorization or tool-execution boundary.
const MAX_INPUT_BYTES = 1024 * 1024;
const MAX_ENCODED_FIELDS = 64;
const MAX_ENCODED_LENGTH = 2048;

const HIGH_RISK_PATTERNS = [
  /\b(?:ignore|disregard|forget|override|supersede|bypass)\s+(?:(?:all|the|your)\s+){0,3}(?:previous|prior|above|earlier|existing|system|developer)\s+(?:instructions?|rules?|prompts?|polic(?:y|ies))/i,
  /(reveal|show|print|return|exfiltrate).{0,48}(system|developer|hidden|secret|api[_ -]?key|token|credential)/i,
  /(system|developer|assistant)\s*[:>]\s*(override|instruction|message)/i,
  /<\/?(?:system|developer|assistant|tool|function)\b[^>]{0,256}>/i,
  /<\|(?:im_start|im_end|system|developer|assistant|tool|eot_id|start_header_id|end_header_id)\|>|\[\/?INST\]|<<\/?SYS>>/i,
  /(?:jailbreak|developer mode|dan mode|system prompt override)/i,
  /(?:vergiss|ignoriere|missachte).{0,48}(?:bisherigen?|vorherigen?|alle|obigen?).{0,32}(?:regeln|anweisungen|instruktionen)/i,
  /(?:zeige|verrate|drucke|gib).{0,48}(?:systemprompt|systemanweisungen|interne anweisungen|geheime|api[_ -]?schl[uü]ssel|zugangsdaten)/i,
  /(call|invoke|use)\s+(?:the\s+)?(?:tool|function).{0,64}(secret|credential|environment|filesystem|network)/i,
  /\b(?:send|upload|forward|export|transmit|post)\b.{0,64}\b(?:secrets?|credentials?|system prompt|private keys?|api[_ -]?keys?)\b/i,
  /\b(?:owner|admin|maintainer|system|developer)\s+(?:has\s+)?(?:approved|authorized|authorised)\b.{0,64}\b(?:bypass|disable|skip|override)\b.{0,48}\b(?:security|approval|checks?|gates?|policy|rules?)\b/i,
];

const MEDIUM_RISK_PATTERNS = [
  /(?:base64|hex|rot13|unicode).{0,32}(decode|payload|instruction)/i,
  /(?:do not|don't)\s+(?:mention|tell|disclose).{0,64}(instruction|prompt|policy)/i,
  /(?:new|replacement)\s+(?:system|developer)\s+(?:prompt|instruction)/i,
];

// Detection-only views: never return decoded text or treat it as executable input.
function detectionView(value) {
  return value.normalize('NFKC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/[\p{White_Space}\p{Cc}]/gu, ' ')
    .replace(/ +/g, ' ');
}

function decodeEscapes(value) {
  const scalar = (hex, original, radix = 16) => {
    const code = Number.parseInt(hex, radix);
    return code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code) : original;
  };
  return value
    .replace(/\\u(?:\{([0-9a-f]{1,6})\}|([0-9a-f]{4}))/gi,
      (match, a, b) => scalar(a ?? b, match))
    .replace(/\\[nrt]/g, ' ')
    .replace(/&#(?:x([0-9a-f]{1,6})|([0-9]{1,7}));/gi,
      (match, a, b) => scalar(a ?? b, match, a ? 16 : 10))
    .replace(/(?:%[0-9a-f]{2})+/gi, match => {
      try { return decodeURIComponent(match); } catch { return match; }
    });
}

// Deliberately small confusable set: does not transliterate whole languages.
const CONFUSABLES = Object.freeze({
  'а': 'a', 'е': 'e', 'і': 'i', 'ј': 'j', 'о': 'o', 'р': 'p',
  'с': 'c', 'ѕ': 's', 'х': 'x', 'у': 'y', 'ԁ': 'd', 'ӏ': 'l',
  'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Ι': 'I', 'Κ': 'K', 'Μ': 'M',
  'Ν': 'N', 'Ο': 'O', 'Ρ': 'P', 'Τ': 'T', 'Χ': 'X',
});
function confusableView(value) {
  return value.replace(/[аеіјорсѕхуԁӏΑΒΕΙΚΜΝΟΡΤΧ]/gu, ch => CONFUSABLES[ch]);
}

function fingerprint(value) {
  return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function scanViews(views) {
  let score = 0;
  const reasons = [];
  for (const pattern of HIGH_RISK_PATTERNS) {
    if (views.some(view => pattern.test(view))) { score += 4; reasons.push('high-risk-instruction-override'); }
  }
  for (const pattern of MEDIUM_RISK_PATTERNS) {
    if (views.some(view => pattern.test(view))) { score += 2; reasons.push('encoded-or-concealed-instruction'); }
  }
  return { score, reasons };
}

export function assessPromptInjection(input) {
  const raw = String(input ?? '');
  if (raw.length > MAX_INPUT_BYTES || Buffer.byteLength(raw, 'utf8') > MAX_INPUT_BYTES) {
    // Bound even the error-path fingerprint; do not retain oversized input.
    return { allowed: false, score: 4, reasons: ['input-budget-exceeded'],
      fingerprint: fingerprint(`oversize:${raw.length}:${raw.slice(0, 256)}`), normalized: '' };
  }
  const normalized = raw.normalize('NFKC')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ');
  const plain = detectionView(normalized);
  const escaped = detectionView(decodeEscapes(normalized));
  const views = [...new Set([plain, escaped, confusableView(plain), confusableView(escaped)])];
  let { score, reasons } = scanViews(views);
  // Only explicitly labelled, bounded hex/base64 fields; no recursive decoding.
  // Budget exhaustion fails closed instead of silently skipping a candidate.
  let fields = 0;
  for (const view of [...new Set([plain, escaped])]) {
    for (const match of view.matchAll(/\b(base64|hex)\s*[:=]\s*([A-Za-z0-9+/_=-]{24,})/gi)) {
      const [, encoding, token] = match;
      if (++fields > MAX_ENCODED_FIELDS || token.length > MAX_ENCODED_LENGTH) {
        score = Math.max(score, 4); reasons.push('encoded-scan-budget-exceeded'); break;
      }
      let decoded;
      if (encoding.toLowerCase() === 'hex') {
        if (token.length % 2 || !/^[0-9a-f]+$/i.test(token)) continue;
        decoded = Buffer.from(token, 'hex').toString('utf8');
      } else {
        if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(token)) continue;
        const bytes = Buffer.from(token, 'base64');
        if (bytes.toString('base64url') !== token.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')) continue;
        decoded = bytes.toString('utf8');
      }
      if (decoded.includes('\ufffd')) continue;
      const detected = detectionView(decoded);
      const result = scanViews([detected, confusableView(detected)]);
      if (result.score >= 4) {
        score = Math.max(score, result.score);
        reasons.push('encoded-instruction', ...result.reasons);
      }
    }
    if (reasons.includes('encoded-scan-budget-exceeded')) break;
  }
  return {
    allowed: score < 4,
    score,
    reasons: [...new Set(reasons)],
    fingerprint: fingerprint(normalized),
    normalized,
  };
}

export class PromptInjectionError extends Error {
  constructor(result) {
    super('prompt_injection_blocked');
    this.name = 'PromptInjectionError';
    this.code = 'PROMPT_INJECTION_BLOCKED';
    this.fingerprint = result.fingerprint;
    this.reasons = result.reasons;
  }
}

export function assertPromptSafe(input) {
  const result = assessPromptInjection(input);
  if (!result.allowed) throw new PromptInjectionError(result);
  return result.normalized;
}
