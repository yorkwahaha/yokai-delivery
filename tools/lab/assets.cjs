"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const sharp = require("sharp");

const imageFormats = { ".webp": "webp", ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg" };
const audioFormats = { ".mp3": "mp3", ".wav": "wav", ".ogg": "ogg" };

async function inspect(file) {
  const input = path.resolve(file);
  const extension = path.extname(input).toLowerCase();
  const stat = await fs.stat(input);
  if (!stat.isFile()) throw new Error("Expected a file: " + file);
  const record = { file, bytes: stat.size };

  if (Object.hasOwn(imageFormats, extension)) {
    const image = sharp(input, { failOn: "warning" });
    const { format, width, height, hasAlpha } = await image.metadata();
    if (format !== imageFormats[extension]) throw new Error(file + " contains " + format);
    const { isOpaque } = await image.stats();
    return { ...record, format, width, height, hasAlpha, hasTransparentPixels: !isOpaque };
  }

  if (Object.hasOwn(audioFormats, extension)) {
    const probe = execFileSync("ffprobe", [
      "-v", "error", "-protocol_whitelist", "file,pipe", "-f", audioFormats[extension],
      "-select_streams", "a:0", "-show_entries",
      "format=format_name,duration:stream=codec_name,sample_rate,channels", "-of", "json", input
    ], { encoding: "utf8", timeout: 30_000 });
    const audio = JSON.parse(probe);
    if (!audio.streams?.length) throw new Error("No audio stream: " + file);
    const { codec_name, sample_rate, channels } = audio.streams[0];
    const decode = spawnSync("ffmpeg", [
      "-nostdin", "-hide_banner", "-nostats", "-xerror", "-protocol_whitelist", "file,pipe",
      "-f", audioFormats[extension], "-i", input, "-map", "0:a:0",
      "-af", "ebur128=peak=true:framelog=verbose", "-f", "null", "-"
    ], { encoding: "utf8", timeout: 30_000 });
    if (decode.error) throw decode.error;
    if (decode.status !== 0) throw new Error("FFmpeg decode failed: " + file + "\n" + decode.stderr);
    const peak = /True peak:\s+Peak:\s+(-?inf|[-+]?\d+(?:\.\d+)?)\s+dBFS/i.exec(decode.stderr);
    if (!peak) throw new Error("FFmpeg did not report a true peak: " + file);
    const truePeakDbtp = Number.isFinite(Number(peak[1])) ? Number(peak[1]) : peak[1];
    return { ...record, ...audio.format, codec_name, sample_rate, channels, truePeakDbtp };
  }

  throw new Error("Unsupported image/audio extension: " + file);
}

async function main(files) {
  if (!files.length) throw new Error("Usage: npm run lab:assets -- <image.webp> <audio.mp3>");
  const results = [];
  for (const file of files) results.push(await inspect(file));
  console.log(JSON.stringify(results, null, 2));
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
