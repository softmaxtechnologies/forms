// Built-in math captcha (no external keys needed). Stateless + signed with APP_SECRET.
import crypto from 'crypto';

const secret = () => process.env.APP_SECRET || 'dev-only-secret-change-me';
const mac = (text) => crypto.createHmac('sha256', secret()).update(text).digest('hex');
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

export function createCaptcha() {
  let a = rand(2, 12);
  let b = rand(2, 9);
  const op = ['+', '−', '×'][rand(0, 2)];
  if (op === '−' && b > a) [a, b] = [b, a];
  const answer = op === '+' ? a + b : op === '−' ? a - b : a * b;

  const exp = Date.now() + 15 * 60 * 1000;
  const nonce = crypto.randomBytes(6).toString('hex');
  const sig = mac(`${answer}|${exp}|${nonce}`);
  const token = Buffer.from(`${exp}.${nonce}.${sig}`).toString('base64url');
  return { question: `${a} ${op} ${b} = ?`, token };
}

export function verifyCaptcha(token, answer) {
  try {
    const n = parseInt(String(answer).trim(), 10);
    if (!Number.isFinite(n)) return false;
    const [exp, nonce, sig] = Buffer.from(String(token), 'base64url').toString().split('.');
    if (!exp || !nonce || !sig || Date.now() > Number(exp)) return false;
    const expected = mac(`${n}|${exp}|${nonce}`);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
