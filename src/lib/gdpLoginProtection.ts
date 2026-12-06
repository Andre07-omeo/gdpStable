
import 'server-only';
import { createHash } from 'crypto';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_ENTRIES = 10000;

type Attempt = {
    count: number;
    expiresAt: number;
    blockedUntil: number;
};

const scope = globalThis as typeof globalThis & {
    __gdpLoginAttempts?: Map<string, Attempt>;
};

const attempts =
    scope.__gdpLoginAttempts ??
    new Map<string, Attempt>();

scope.__gdpLoginAttempts = attempts;

function keyFor(email: string) {

    return createHash('sha256')
        .update(email.toLowerCase().trim())
        .digest('hex');
}

function cleanup(now: number) {

    for (const [key, entry] of attempts) {

        if (
            entry.expiresAt <= now &&
            entry.blockedUntil <= now
        ) {
            attempts.delete(key);
        }
    }
}

export function reserveLoginAttempt(email: string) {

    const now = Date.now();

    cleanup(now);

    const key = keyFor(email);

    let entry = attempts.get(key);

    if (entry && entry.blockedUntil > now) {

        return {
            allowed: false,
            retryAfter: Math.ceil(
                (entry.blockedUntil - now) / 1000
            )
        };
    }

    if (!entry) {

        if (attempts.size >= MAX_ENTRIES) {

            return {
                allowed: false,
                retryAfter: 60
            };
        }

        entry = {
            count: 0,
            expiresAt: now + WINDOW_MS,
            blockedUntil: 0
        };

        attempts.set(key, entry);
    }

    // Reservation synchrone avant la verification bcrypt.
    // Evite les tentatives simultanees sans limite.

    if (entry.count >= MAX_ATTEMPTS) {

        entry.blockedUntil = now + WINDOW_MS;

        return {
            allowed: false,
            retryAfter: WINDOW_MS / 1000
        };
    }

    entry.count++;

    if (entry.count >= MAX_ATTEMPTS) {

        entry.blockedUntil = now + WINDOW_MS;
    }

    return {
        allowed: true,
        retryAfter: 0
    };
}

export function clearLoginAttempts(email: string) {

    attempts.delete(keyFor(email));
}
