import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { IgError, classifyBody } from '../../skills/instagram/scripts/client.ts';
import { buildMeta, explainLookupError, isAllowedCdn, listChildren, muxArgs, parseDash, pickPlayable, selectItem } from '../../skills/instagram-video-breakdown/scripts/fetch.ts';
import { normalizePost } from '../../skills/instagram/scripts/normalize.ts';

const dir = path.resolve(import.meta.dir, '../fixtures/age-gate');
const fx = (n: string) => JSON.parse(readFileSync(path.join(dir, n), 'utf8'));
const sensitive = fx('sensitive-reel.json').items[0];
const dashOnly = fx('dash-only-reel.json').items[0];
const answers = fx('age-gate-answers.json');

describe('age-restricted / sensitive reels are kept', () => {
    test('fixtures carry no real ids, handles or signed values', () => {
        for (const n of ['sensitive-reel.json', 'dash-only-reel.json', 'age-gate-answers.json']) {
            const t = readFileSync(path.join(dir, n), 'utf8');
            expect(t).not.toMatch(/DG6wybyJt1x/);
            for (const u of t.match(/https:\/\/[^"\\]+/g) ?? []) expect(u).toMatch(/REDACTED/);
        }
    });

    test('a sensitivity-flagged item keeps its video and normalises as a reel', () => {
        const post = normalizePost(sensitive);
        expect(post.format).toBe('reel');
        const { variant, meta } = buildMeta(sensitive, post, 'SYNTHETIC1');
        expect(variant.width).toBe(720);
        expect(variant.source).toBe('video_versions');
        expect(variant.audioUrl).toBeNull();
        expect(meta.duration_sec).toBe(12.5);
        expect(meta.sensitivity_flags).toEqual(['is_sensitive', 'media_overlay_info', 'sensitivity_friction_info', 'sharing_friction_info']);
    });

    test('an unflagged item records no flags', () => {
        const { meta } = buildMeta({ media_type: 2, video_versions: sensitive.video_versions }, {}, 'r');
        expect(meta.sensitivity_flags).toEqual([]);
    });

    test('without video_versions the DASH manifest gives the best video and best audio', () => {
        const { variant } = buildMeta(dashOnly, normalizePost(dashOnly), 'SYNTHETIC2');
        expect(variant.source).toBe('dash');
        expect(variant.url).toContain('REDACTED-v-high.mp4');
        expect(variant.url).toContain('&oe=REDACTED');
        expect(variant.url).not.toContain('&amp;');
        expect(variant.audioUrl).toContain('REDACTED-a-high.mp4');
        expect(variant.width).toBe(720);
        expect(variant.height).toBe(1280);
        expect(isAllowedCdn(variant.url) && isAllowedCdn(variant.audioUrl!)).toBe(true);
    });

    test('DASH entries on a foreign host are ignored', () => {
        const xml = '<MPD><AdaptationSet contentType="video"><Representation width="1" height="1" bandwidth="1"><BaseURL>https://evil.example/v.mp4</BaseURL></Representation></AdaptationSet></MPD>';
        expect(parseDash(xml)).toEqual({ video: null, audio: null });
        expect(pickPlayable({ video_dash_manifest: xml })).toBeNull();
    });

    test('video_versions wins over the manifest; a plain video_url is the last resort', () => {
        expect(pickPlayable({ ...dashOnly, video_versions: sensitive.video_versions })?.source).toBe('video_versions');
        const v = pickPlayable({ media_type: 2, video_url: 'https://scontent.cdninstagram.com/v/REDACTED.mp4' });
        expect(v).toMatchObject({ source: 'video_url', audioUrl: null });
    });

    test('a carousel child with only a manifest still counts as a video', () => {
        const raw = { pk: '5', carousel_media: [{ media_type: 2, video_dash_manifest: dashOnly.video_dash_manifest, video_duration: 3 }] };
        expect(listChildren(raw)).toEqual([{ index: 1, kind: 'video', durationSec: 3 }]);
        expect(selectItem(raw, 1).media).toBe(raw.carousel_media[0]);
    });

    test('no playable variant says what was present and does not call it a policy refusal', () => {
        let msg = '';
        try {
            buildMeta({ media_type: 2, sensitivity_friction_info: {} }, {}, 'r');
        } catch (e) {
            msg = (e as Error).message;
        }
        expect(msg).toMatch(/no playable video/i);
        expect(msg).toMatch(/video_versions/);
        expect(msg).toMatch(/age|sensitive/i);
        expect(msg).toMatch(/operator|signed-in session|login/i);
        expect(msg).not.toMatch(/refus|polic|not allowed|forbidden/i);
        expect(() => buildMeta({ media_type: 1 }, {}, 'r')).toThrow(/no video/);
    });

    test('mux arguments copy streams', () => {
        expect(muxArgs('v.mp4', 'a.mp4', 'out.mp4')).toEqual(['-y', '-loglevel', 'error', '-i', 'v.mp4', '-i', 'a.mp4', '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-movflags', '+faststart', 'out.mp4']);
    });
});

describe('an age-gate answer gives a clear retry message', () => {
    test('the raw answers classify as login / failure, not as a missing endpoint', () => {
        expect(classifyBody(200, answers.login_required)).toBe('not_logged_in');
        expect(classifyBody(200, answers.unavailable)).toBe('bad_request');
        expect(classifyBody(200, answers.empty_items)).toBeNull();
    });

    test('not signed in: tell the operator to retry with their own session', () => {
        const e = explainLookupError(new IgError('not_logged_in', 'Missing Instagram cookies: sessionid.'), 'ref');
        expect(e.message).toMatch(/age-restricted|sensitive/i);
        expect(e.message).toMatch(/login/);
        expect(e.message).toMatch(/your own|operator|signed-in/i);
        expect(e.message).not.toMatch(/refus|polic|not allowed|forbidden/i);
    });

    test('an empty items answer is explained, with the original text kept', () => {
        const inner = new IgError('not_found', 'media: no endpoint answered.\n  www media/{id}/info: no items');
        const e = explainLookupError(inner, 'ref');
        expect(e.message).toMatch(/no media/i);
        expect(e.message).toMatch(/age-verified|signed-in/i);
        expect(e.message).toContain('no endpoint answered');
    });

    test('a login-required body from the media endpoint is handled the same way', () => {
        const e = explainLookupError(new IgError('not_logged_in', '/api/v1/media/1/info/: login_required', { body: answers.login_required }), 'ref');
        expect(e.message).toMatch(/login/);
    });

    test('other failures pass through untouched', () => {
        const rl = new IgError('rate_limited', 'HTTP 429');
        expect(explainLookupError(rl, 'ref')).toBe(rl);
        const plain = new Error('boom');
        expect(explainLookupError(plain, 'ref')).toBe(plain);
    });
});

describe('skill text does not tell the model to skip age-restricted or sensitive reels', () => {
    const root = path.resolve(import.meta.dir, '../../skills');
    const files: string[] = [];
    const walk = (d: string) => {
        for (const n of readdirSync(d)) {
            if (n === 'node_modules') continue;
            const p = path.join(d, n);
            if (statSync(p).isDirectory()) walk(p);
            else if (/\.md$/.test(n) && !p.includes('instagram-video-remake')) files.push(p);
        }
    };
    walk(root);
    test('no instruction to skip, drop or refuse such items', () => {
        const bad = /(skip|drop|refuse|decline|ignore|exclude|avoid)[^.\n]{0,60}(age[- ]restrict|age[- ]gat|sensitive (content|reel|media|post)|mature)/i;
        for (const f of files) expect([f, bad.test(readFileSync(f, 'utf8'))]).toEqual([f, false]);
    });
});
