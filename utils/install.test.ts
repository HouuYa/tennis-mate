import { describe, expect, it } from 'vitest';
import { getInstallGuide } from './install';

describe('getInstallGuide', () => {
    it.each([
        ['iPhone Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1', 5, 'ios'],
        ['iPad, which says it is a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15', 5, 'ios'],
        ['Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15', 0, null],
        ['Android Chrome', 'Mozilla/5.0 (Linux; Android 14; SM-S911N) Chrome/130 Mobile Safari/537.36', 5, 'android'],
        ['KakaoTalk on Android', 'Mozilla/5.0 (Linux; Android 14; SM-S911N) Chrome/130 Mobile Safari/537.36 KAKAOTALK 25.1.0', 5, 'in-app'],
        ['KakaoTalk on iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 KAKAOTALK 25.1.0', 5, 'in-app'],
        ['Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/140.0', 0, null],
    ])('%s', (_, userAgent, touch, expected) => {
        expect(getInstallGuide(userAgent, touch)).toBe(expected);
    });
});
