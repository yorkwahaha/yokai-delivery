'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const sharp = require('sharp');

const sha256Bytes = bytes => createHash('sha256').update(bytes).digest('hex');

// Recreate crops in memory from the public trial frames. The wide tide-crab
// frames are already centre-padded, so their old logical canvas starts at x=128.
async function rainCroppedAssets(root, bosses) {
  const originalManifests = {};
  const croppedManifests = {};
  const cropBytes = new Map();
  const entries = [];

  for (const [boss, , referenceVisibleHeight] of bosses) {
    const dir = `assets/img/stages/rain-port/bosses/${boss}`;
    const manifest = JSON.parse(fs.readFileSync(path.join(root, dir, 'motion-manifest.json'), 'utf8'));
    originalManifests[boss] = manifest;
    const frames = [];
    croppedManifests[boss] = {
      schema: 1, status: 'DEV_CROPPED_CANDIDATE_NOT_PROMOTED',
      boss, stage: 'rain-port', canvas: [768, 576], anchorX: 384,
      referenceVisibleHeight, frames
    };

    for (const [move, clip] of Object.entries(manifest.clips)) {
      for (const { file, bottom_y, sha256, phase } of clip.frames ?? Object.values(clip.phases).flat()) {
        // Retained source poses outside the princess's playback plan have no crop.
        if (boss === 'shipwreck-princess' && (phase === 'neutral' || (move === 'hurt' && phase === 'recovery'))) continue;
        const sourcePath = `${dir}/${file}`;
        const source = fs.readFileSync(path.join(root, sourcePath));
        assert.equal(sha256Bytes(source), sha256, sourcePath);
        const wide = boss === 'tide-crab' && move === 'rainVortex';
        const offset = wide ? 128 : 0;
        const i = frames.length;
        const crop = { x: 48 + i % 17, y: 38 + i % 13, width: 600 - i % 11, height: 468 - i % 7 };
        const rect = { left: offset + crop.x, top: crop.y, width: crop.width, height: crop.height };
        const { width, height } = await sharp(source).metadata();
        assert.deepEqual([width, height], [wide ? 1024 : 768, 576], file);

        const cropped = await sharp(source).extract(rect).webp({ lossless: true }).toBuffer();
        const expected = await sharp(source).extract(rect).flatten({ background: '#fff' }).raw().toBuffer();
        const actual = await sharp(cropped).flatten({ background: '#fff' }).raw().toBuffer();
        assert.ok(actual.equals(expected), `${file}: crop matches source pixels`);
        const candidate = { width: crop.width, height: crop.height, sha256: sha256Bytes(cropped) };
        const originalSha256 = wide
          ? sha256Bytes(await sharp(source).extract({ left: 128, top: 0, width: 768, height: 576 })
            .webp({ lossless: true }).toBuffer())
          : sha256;
        cropBytes.set(`${boss}/${file}`, cropped);
        frames.push({
          file, bottom_y, crop: { ...crop }, candidate: { ...candidate }, originalSha256,
          anchorInCrop: { x: 384 - crop.x, y: bottom_y - crop.y }
        });
        entries.push({
          boss, file, sourcePath, crop, anchor: { bottom_y },
          original: { sha256: originalSha256 }, candidate
        });
      }
    }
  }
  return { originalManifests, croppedManifests, entries, cropBytes };
}

module.exports = { rainCroppedAssets };
