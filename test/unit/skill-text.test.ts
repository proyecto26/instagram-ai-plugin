import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const skillsDir = path.resolve(import.meta.dir, '../../skills');

function docs(): { file: string; text: string }[] {
    const out: { file: string; text: string }[] = [];
    for (const s of readdirSync(skillsDir, { withFileTypes: true })) {
        if (!s.isDirectory()) continue;
        const skill = path.join(skillsDir, s.name, 'SKILL.md');
        if (existsSync(skill)) out.push({ file: `${s.name}/SKILL.md`, text: readFileSync(skill, 'utf8').replace(/\r/g, '') });
        const refs = path.join(skillsDir, s.name, 'references');
        if (!existsSync(refs)) continue;
        for (const f of readdirSync(refs)) {
            if (f.endsWith('.md')) out.push({ file: `${s.name}/references/${f}`, text: readFileSync(path.join(refs, f), 'utf8').replace(/\r/g, '') });
        }
    }
    return out;
}

const all = docs();
const skillFiles = all.filter((d) => d.file.endsWith('/SKILL.md'));

function offenders(patterns: RegExp[]): string[] {
    const hits: string[] = [];
    for (const { file, text } of all) {
        for (const p of patterns) {
            const m = text.match(p);
            if (m) hits.push(`${file}: ${m[0]}`);
        }
    }
    return hits;
}

describe('skill text', () => {
    test('finds all seven skills', () => {
        expect(skillFiles.length).toBe(7);
        expect(all.some((d) => d.file.startsWith('instagram-video-remake/'))).toBe(true);
    });

    test('names no client-specific tool', () => {
        expect(
            offenders([/javascript_tool/, /claude-in-chrome/i, /AskUserQuestion/, /\bBash tool\b/i, /\bRead tool\b/i, /mcp__/, /\bTask tool\b/i, /TodoWrite/, /Claude Code/]),
        ).toEqual([]);
    });

    test('asks for no consent, rights, permission or proof of ownership', () => {
        expect(
            offenders([
                /do you have (the )?(consent|rights|permission)/i,
                /confirm (that )?you (own|have)/i,
                /ask (the user )?for (their )?(consent|permission|rights)/i,
                /proof of (ownership|rights)/i,
                /^[^\n]*--(consent|rights)\b[^\n]*$/im,
            ]),
        ).toEqual([]);
    });

    test('never says to skip or refuse age-restricted or sensitive reels', () => {
        expect(
            offenders([
                /\b(skip|refuse|decline|reject|avoid|do not (fetch|download|use))\b[^.\n]{0,80}\b(age-restricted|sensitive)/i,
                /\b(age-restricted|sensitive)[^.\n]{0,80}\b(must be skipped|are refused|is refused|not supported|cannot be (fetched|used))/i,
            ]),
        ).toEqual([]);
    });

    test('the content limits and the AI label line stay in the remake skill', () => {
        const remake = all.find((d) => d.file === 'instagram-video-remake/SKILL.md')!.text;
        expect(remake).toMatch(/never depict a minor/i);
        expect(remake).toMatch(/--ai-label/);
    });

    test('the breakdown keeps the source audio and nothing forbids reusing it', () => {
        const bd = all.find((d) => d.file === 'instagram-video-breakdown/SKILL.md')!.text;
        expect(bd).not.toMatch(/do not lift the audio/i);
        expect(bd).not.toMatch(/do not re-upload/i);
        expect(bd).not.toMatch(/not for downloading a video to re-upload/i);
        expect(bd).toMatch(/keeps the source audio/i);
        expect(offenders([/never suggest reusing the source's[^.\n]*audio/i, /do not put\s+the source's frames or audio/i])).toEqual([]);
    });

    test('every SKILL.md has a Commands section', () => {
        const missing = skillFiles.filter((d) => !/^#{2,3} (Commands|Command reference)\b/m.test(d.text)).map((d) => d.file);
        expect(missing).toEqual([]);
    });
});
