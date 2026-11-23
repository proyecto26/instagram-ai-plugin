# Changelog


## Unreleased

- docs: README and manifest descriptions list all seven skills and the current remake flow, with no consent or
  rights step. The breakdown skill no longer says not to lift or reuse the source audio (it keeps it; the remake
  reuses it by default, or replaces it on request). Every SKILL.md has a Commands table (inputs and outputs), and
  client-specific tool names are gone from the skill text. `test/unit/skill-text.test.ts` guards all of it.

- instagram-video-breakdown: `fetch` keeps age-restricted and sensitive-flagged reels. An item without
  `video_versions` falls back to `video_url`, then to the best video and audio of its DASH manifest (joined
  with ffmpeg, no re-encode). A login-required or empty answer now says to retry with the user's own
  signed-in session. `meta.json` gains `sensitivity_flags` (names only).
- instagram-video-remake: from a source and one identity photo to a finished file with fewer steps. New
  `identity` (the character card, written from the photo), `targets` (per stretch: a strip of the whole stretch
  at 4 or more frames per second, the answers filled in by looking at it; seeds `first`, `last` or a time),
  `plan` (swap or keep, point, crop, tier and a prompt built from the card and the targets, never typed by the
  user) and `run` (`--resume`, `--auto-approve`; an attempt is reused only while the hashes of the photo, card,
  target and plan entry still match). A shot over 10 s is cut into stretches that overlap by 8 frames and are
  joined with a crossfade. `init --from-breakdown` also takes the sound Instagram credits and the shot review.
  `audio` keeps the source's sound by default, each piece of the timeline taking its own source time range
  (`--audio source|none|<file>`), and always writes `final.mp4` and `final_silent.mp4`; the picture keeps the
  source size unless `--canvas fit|cover` exports 1080x1920. `--consent` and `--rights` are gone (the flags are
  refused by name); a `remake.json` that carries `consent` or `rights` still loads. Shared logic with the TikTok
  remake (`audio`, `cadence`, `comfy`, `ff`, `graphs`, `plan`, `stretch`) is pinned by hash in
  `skills/instagram-video-remake/scripts/SHARED.sha256`.

- breakdown: shot image times (`first_t`, `mid_t`, `last_t`, `strip_times`, burned labels) stay on the video
  clock when the video track starts late; only the seek uses the file's clock.
- instagram-video-breakdown: `frames` reads the breakdown's working file (the constant-rate copy) and
  takes `--from`/`--to` on the video clock.
- instagram-video-breakdown: cuts are measured and stored as frames (`breakdown.json` `timebase` and
  `cuts.frames`; seconds are derived). A variable-rate source is analysed on a constant-rate copy
  (`source/work_cfr.mp4`). `--add-cut` moves to the strongest change within 2 frames and reports it
  (`snapped`); new `--add-cut-frame`; corrections are kept per working file and moved from seconds
  to frames on first use. `analysis_id` covers the file hash, the rate and the frame cuts.
- instagram-video-remake: `init --from-breakdown <folder>` starts a run from a breakdown: its working file and
  frame cuts are adopted (nothing measured again); refused when the breakdown predates frame cuts or its file
  changed.
- New skill `instagram-video-remake`: replace one person in a video, keeping the
  performance, the scene and everyone else, with MiniMax H3 in a local ComfyUI. Commands: `doctor`,
  `init`, `swap` (whole frame, or a crop around a small subject,
  with a point to pick the person and an optional reversed pass), `continue` (extends a shot,
  anchored on its last frames), `place`, `approve`, `assemble`, `audio` (source sound, or a longer
  recording placed by waveform matching; never looped), `compare`, `status`. Everything is
  recorded in `remake.json` (`ig.remake.v1`). Nothing is published and nothing leaves the computer.
- instagram: reels publish through the "comet async" request the web composer uses (`scripts/comet.ts`),
  after the plain form started answering HTTP 200 with an empty body. The publish step repeats only on an
  explicit "still processing" answer, and an unclear answer stays in the pending ledger. Verified live
  on 2026-11-13.
- instagram: `post reel --tag`, `--collab`, `--ai-label`, `post story --mention` and `--ai-label`
  (experimental; recipients must be approved with the `--approve` string the dry run prints).

## Unreleased (2026-11-11)

- New skill `instagram-video-breakdown`: `fetch` (one reel, story or carousel video through the
  session, or `--file`), `analyze` (cuts from ffmpeg's scene score plus frame-difference spikes,
  per-shot first/last frames, sheets and 2 fps strips, a low-motion hint, text-change candidates,
  loudness, gated tempo and cuts-on-beat), `frames`, `transcribe` (import `.srt`/`.vtt`/JSON or
  run your own recogniser; a Whisper recipe is included, no model is bundled or downloaded),
  `review` / `apply-review` (validated answers; script only from a transcript; voice and music
  stay unconfirmed without evidence) and `summary` (writes `recreate.md`). Needs ffmpeg.
- Media downloads go to Instagram's CDN hosts only, over https, without cookies.

## Unreleased (2026-11-04)

Verified on a real account: photo, carousel, reel, story (photo and video), comment and reply.

- `whoami` reads the signed-in account from the home page; the users/{id}/info endpoint answers
  429 to every web session and is no longer used.
- Every `--confirm` write needs `--account <username>` and refuses if the session is another
  account. Dry runs show `signedInAs`; `login` reports the username.
- Video stories (up to 60 s, with a cover). Story results link to `/stories/<user>/<pk>/`.
- Comments and replies use the web client's GraphQL mutation on `/api/graphql`.
- `delete` removed by design; the live write test that relied on it was dropped.
- Known issue: `edit-caption` answers HTTP 500 and stays behind `--experimental`.

## 0.1.0 (2026-11-03)

First release.

- `instagram` skill: Chrome or imported-cookie login with storage locked to the current user;
  reads (profile, posts, media, comments, hashtag, search) with REST, GraphQL and embedded
  fallbacks; `audit` and `swipe` metrics; dry-run-first publishing of photos, carousels and reels;
  edit caption; story, delete, comment and reply; every write needs `--experimental` until verified live; pending-publish ledger; stop on
  429, checkpoint and action blocked; `probe`.
- `instagram-content`: content workflow, plus TypeScript ports of caption-lint, hook-score, beats
  and AI-tell detect/humanize, at output parity with the Python originals.
- `instagram-audit`, `instagram-research`, `instagram-ads` skills.
- Manifests for Claude Code, Codex, and Agent Plugins 1.0.
- Not yet verified live: every write. See `test/live.test.ts` and the evidence column in
  `skills/instagram/references/endpoints.md`.
