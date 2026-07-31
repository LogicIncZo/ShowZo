/**
 * slop-detector.ts — Automated quality gates for ShowZo pipeline
 *
 * Catches "AI slop": outputs that look complete but have zero value.
 * Checks run at two stages:
 *   1. **During recording** (step health) — catches stuck browser, cascading failures
 *   2. **Post-production** (video quality) — catches broken video, missing audio, duplicate frames
 *
 * Design principle: fast, deterministic checks using file metadata and
 * filesystem probes (ffprobe). No inference, no LLM calls.
 */

import { existsSync, statSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";

// ── Types ──────────────────────────────────────────────────────────────────

export interface SlopCheck {
  name: string;
  passed: boolean;
  detail: string;
  severity: "error" | "warn" | "info";
}

export interface SlopReport {
  passed: boolean;
  checks: SlopCheck[];
  summary: string;
  /** "pass" = ship it; "retry" = rerun pipeline; "abort" = kill pipeline now */
  recommendation: "pass" | "retry" | "abort";
}

// ── Constants ──────────────────────────────────────────────────────────────

const GENERIC_SELECTORS = new Set([
  "a, button, [role=button]",
  "a",
  "button",
  "input[type=search]",
  "input[type=search], input[placeholder*=search], [aria-label*=search]",
  "[role=button]",
]);

const AGENT_BROWSER_UNSUPPORTED_PATTERNS = [
  /:has-text\(/,
  /:has\(/,
  /:contains\(/,
  />> /,  // Playwright chaining
];

// ── During-recording checks ────────────────────────────────────────────────

export interface RecordingHealth {
  planSteps: number;
  completedSteps: number;
  failedSteps: number;
  screenshotsDir: string;
  screenshotCount: number;
  planStepsData?: Array<{ action: string; target?: string; narration?: string }>;
}

/**
 * Check step success rate. If >40% of steps fail, the pipeline is wasting
 * resources producing garbage — should abort.
 */
export function checkStepSuccessRate(ctx: Pick<RecordingHealth, "planSteps" | "completedSteps">): SlopCheck {
  const failed = ctx.planSteps - ctx.completedSteps;
  const failRate = ctx.planSteps > 0 ? failed / ctx.planSteps : 0;
  const passed = failRate < 0.4;

  return {
    name: "step-success-rate",
    passed,
    detail: `${ctx.completedSteps}/${ctx.planSteps} steps succeeded (${(failRate * 100).toFixed(0)}% failure)`,
    severity: failRate >= 0.5 ? "error" : failRate >= 0.3 ? "warn" : "info",
  };
}

/**
 * Compare consecutive screenshots by file size as a fast proxy for
 * content similarity. Identical sizes for non-tiny PNGs of the same
 * window size strongly imply the browser is stuck on the same page.
 *
 * Threshold: if >90% of consecutive screenshot pairs have near-identical
 * sizes, the browser is likely stuck.
 */
export function checkScreenshotUniqueness(screenshotsDir: string, threshold = 0.9): SlopCheck {
  if (!existsSync(screenshotsDir)) {
    return { name: "screenshot-uniqueness", passed: true, detail: "Screenshots directory not found yet", severity: "info" };
  }

  const files = readdirSync(screenshotsDir)
    .filter((f) => f.endsWith(".png"))
    .sort();

  if (files.length < 2) {
    return { name: "screenshot-uniqueness", passed: true, detail: `Only ${files.length} screenshot(s) — not enough to compare`, severity: "info" };
  }

  let nearIdenticalPairs = 0;
  let totalPairs = 0;

  for (let i = 1; i < files.length; i++) {
    try {
      const prevSize = statSync(join(screenshotsDir, files[i - 1])).size;
      const currSize = statSync(join(screenshotsDir, files[i])).size;

      // For PNG screenshots of the same page at the same resolution,
      // identical content produces identical file sizes. Allow 2% tolerance
      // for minor compression variance.
      const maxSize = Math.max(prevSize, currSize);
      const ratio = maxSize > 0 ? Math.abs(prevSize - currSize) / maxSize : 0;
      totalPairs++;

      if (ratio < 0.02) {
        nearIdenticalPairs++;
      }
    } catch {
      // File may have been deleted between readdir and stat
    }
  }

  if (totalPairs === 0) {
    return { name: "screenshot-uniqueness", passed: true, detail: "No comparable screenshot pairs", severity: "info" };
  }

  const dupRate = nearIdenticalPairs / totalPairs;
  const passed = dupRate < threshold;

  return {
    name: "screenshot-uniqueness",
    passed,
    detail: `${nearIdenticalPairs}/${totalPairs} consecutive screenshot pairs appear identical (${(dupRate * 100).toFixed(0)}% duplication)`,
    severity: dupRate >= threshold ? "error" : dupRate >= threshold * 0.7 ? "warn" : "info",
  };
}

/**
 * Detect generic or unsupported selectors in the plan steps.
 * Plans that rely on vague selector patterns will fail at execution time.
 */
export function checkPlanSelectorQuality(steps?: Array<{ action: string; target?: string; narration?: string }>): SlopCheck {
  if (!steps || steps.length === 0) {
    return { name: "plan-selector-quality", passed: false, detail: "No steps to validate", severity: "error" };
  }

  let genericCount = 0;
  let unsupportedCount = 0;
  let actionSteps = 0;

  for (const step of steps) {
    if (step.action === "click" || step.action === "type" || step.action === "hover") {
      actionSteps++;
      const target = step.target || "";

      if (GENERIC_SELECTORS.has(target)) {
        genericCount++;
      }

      for (const pattern of AGENT_BROWSER_UNSUPPORTED_PATTERNS) {
        if (pattern.test(target)) {
          unsupportedCount++;
          break;
        }
      }
    }
  }

  const issues = [];
  if (genericCount > 0) issues.push(`${genericCount} step(s) use generic selectors`);
  if (unsupportedCount > 0) issues.push(`${unsupportedCount} step(s) use agent-browser-unsupported selectors (:has-text, :has, >>)`);

  const passed = genericCount === 0 && unsupportedCount === 0;

  return {
    name: "plan-selector-quality",
    passed,
    detail: passed
      ? "All plan selectors are specific"
      : issues.join("; ") + (actionSteps > 0 ? ` (${actionSteps} actionable steps checked)` : ""),
    severity: !passed ? "error" : "info",
  };
}

/**
 * Check if any single step has a narration over ~200 chars.
 * Narration length indicates the plan was generated thoughtfully,
 * not a generic fallback.
 */
export function checkNarrationQuality(steps?: Array<{ action: string; target?: string; narration?: string }>): SlopCheck {
  if (!steps || steps.length === 0) {
    return { name: "narration-quality", passed: false, detail: "No steps to validate", severity: "info" };
  }

  let totalNarrationChars = 0;
  let stepsWithNarration = 0;

  for (const step of steps) {
    if (step.narration && step.narration.length > 3) {
      totalNarrationChars += step.narration.length;
      stepsWithNarration++;
    }
  }

  const avgLength = stepsWithNarration > 0 ? totalNarrationChars / stepsWithNarration : 0;
  const passed = avgLength >= 30; // Each narration should be at least a phrase, not just "Click button"

  return {
    name: "narration-quality",
    passed,
    detail: passed
      ? `Average narration length: ${avgLength.toFixed(0)} chars across ${stepsWithNarration} steps`
      : `Narrations are too short or empty (avg ${avgLength.toFixed(0)} chars, ${stepsWithNarration}/${steps.length} with content)`,
    severity: !passed ? "warn" : "info",
  };
}

// ── Post-production checks ─────────────────────────────────────────────────

export interface VideoProbe {
  videoPath: string;
  valid: boolean;
  duration: number;
  width: number;
  height: number;
  sizeBytes: number;
  videoBitrate: number;
  hasAudio: boolean;
  audioDuration: number;
  audioBitrate: number;
  error?: string;
}

/**
 * Probe a video file with ffprobe for all quality-relevant metadata.
 */
export function probeVideo(videoPath: string): VideoProbe {
  const result: VideoProbe = {
    videoPath,
    valid: false,
    duration: 0,
    width: 0,
    height: 0,
    sizeBytes: 0,
    videoBitrate: 0,
    hasAudio: false,
    audioDuration: 0,
    audioBitrate: 0,
  };

  if (!existsSync(videoPath)) {
    result.error = "File not found";
    return result;
  }

  try {
    const output = execSync(
      `ffprobe -v quiet -print_format json -show_format -show_streams "${videoPath}" 2>&1`,
      { encoding: "utf-8", timeout: 10_000 },
    );
    const info = JSON.parse(output);

    result.sizeBytes = parseInt(info.format?.size || "0", 10);
    result.duration = parseFloat(info.format?.duration || "0");
    result.valid = true;

    for (const stream of info.streams || []) {
      if (stream.codec_type === "video") {
        result.width = stream.width || 0;
        result.height = stream.height || 0;
        result.videoBitrate = parseInt(stream.bit_rate || info.format?.bit_rate || "0", 10);
      } else if (stream.codec_type === "audio") {
        result.hasAudio = true;
        result.audioDuration = parseFloat(stream.duration || "0");
        result.audioBitrate = parseInt(stream.bit_rate || "0", 10);
      }
    }
  } catch (e) {
    result.error = (e as Error).message;
  }

  return result;
}

/**
 * Audio coverage: narration should cover at least 50% of video duration.
 * The failed session had 6.5s audio for 58.7s video (11%).
 */
export function checkAudioCoverage(probe: VideoProbe, minRatio = 0.5): SlopCheck {
  if (!probe.valid) {
    return { name: "audio-coverage", passed: false, detail: "Cannot probe video", severity: "error" };
  }

  if (!probe.hasAudio) {
    return { name: "audio-coverage", passed: false, detail: "Video has no audio track at all", severity: "error" };
  }

  // If video has audio but it's very short relative to video, that's slop
  const audioDuration = probe.audioDuration || 0;
  const videoDuration = probe.duration || 1;
  const ratio = audioDuration / videoDuration;
  const passed = ratio >= minRatio;

  return {
    name: "audio-coverage",
    passed,
    detail: `Audio covers ${(ratio * 100).toFixed(1)}% of video (${audioDuration.toFixed(1)}s / ${videoDuration.toFixed(1)}s)`,
    severity: ratio < 0.3 ? "error" : ratio < minRatio ? "warn" : "info",
  };
}

/**
 * Video bitrate sanity. Extremely low bitrate for the resolution
 * means the frames are all identical (efficiently compressed static).
 * The failed session: 84 Kbps at 1280×576.
 */
export function checkVideoQuality(probe: VideoProbe): SlopCheck {
  if (!probe.valid) {
    return { name: "video-quality", passed: false, detail: "Cannot probe video", severity: "error" };
  }

  const megapixels = (probe.width * probe.height) / 1_000_000;
  const bitrateKbps = probe.videoBitrate / 1000;
  const durationSec = probe.duration || 1;
  const fileSizeKB = probe.sizeBytes / 1024;

  // Expected bitrate for screen recording at this resolution:
  // ~200-2000 Kbps depending on motion. Below 100 Kbps is suspicious.
  const bitratePassed = bitrateKbps >= 80 || fileSizeKB / durationSec >= 15;

  // File size per second threshold: at least 15 KB/s for any useful video
  const kbPerSec = fileSizeKB / durationSec;
  const densityPassed = kbPerSec >= 15;

  const passed = bitratePassed && densityPassed;

  if (megapixels > 0) {
    return {
      name: "video-quality",
      passed,
      detail: `${bitrateKbps.toFixed(0)} Kbps at ${probe.width}×${probe.height} (${kbPerSec.toFixed(1)} KB/s)`,
      severity: !passed ? "error" : bitrateKbps < 200 ? "warn" : "info",
    };
  }

  return {
    name: "video-quality",
    passed,
    detail: `${fileSizeKB.toFixed(0)} KB over ${durationSec.toFixed(1)}s (${kbPerSec.toFixed(1)} KB/s)`,
    severity: !passed ? "error" : "info",
  };
}

/**
 * Screenshot-to-step ratio: at least 60% of steps should have a
 * corresponding screenshot. Fewer means steps failed without capture.
 */
export function checkScreenshotCoverage(screenshotsDir: string, planSteps: number): SlopCheck {
  if (!existsSync(screenshotsDir)) {
    return { name: "screenshot-coverage", passed: false, detail: "Screenshots directory not found", severity: "error" };
  }

  const count = readdirSync(screenshotsDir).filter((f) => f.endsWith(".png")).length;
  const ratio = planSteps > 0 ? count / planSteps : 0;
  const passed = ratio >= 0.6 && count >= 2;

  return {
    name: "screenshot-coverage",
    passed,
    detail: `${count} screenshots for ${planSteps} planned steps (${(ratio * 100).toFixed(0)}%)`,
    severity: ratio < 0.4 ? "error" : ratio < 0.6 ? "warn" : "info",
  };
}

/**
 * Detect the "identical last N screenshots" pattern where the browser
 * got stuck and all subsequent error screenshots are the same page.
 * Uses the same file-size-proxy approach as checkScreenshotUniqueness
 * but looks at the last segment of consecutive identical sizes.
 */
export function checkStuckBrowser(screenshotsDir: string): SlopCheck {
  if (!existsSync(screenshotsDir)) {
    return { name: "stuck-browser", passed: true, detail: "No screenshots yet", severity: "info" };
  }

  const files = readdirSync(screenshotsDir)
    .filter((f) => f.endsWith(".png"))
    .sort();

  if (files.length < 3) {
    return { name: "stuck-browser", passed: true, detail: `Only ${files.length} screenshots — too early to detect`, severity: "info" };
  }

  // Walk backwards to find the longest suffix of identical-size files
  let identicalRun = 0;
  let prevSize = -1;

  for (let i = files.length - 1; i >= 0; i--) {
    try {
      const size = statSync(join(screenshotsDir, files[i])).size;
      if (prevSize === -1) {
        prevSize = size;
        identicalRun = 1;
      } else if (Math.abs(size - prevSize) / Math.max(size, prevSize) < 0.02) {
        identicalRun++;
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  const passed = identicalRun < Math.max(3, files.length * 0.5);
  const totalFiles = files.length;

  return {
    name: "stuck-browser",
    passed,
    detail: passed
      ? `No browser stalling detected`
      : `Browser appears stuck: last ${identicalRun}/${totalFiles} screenshots are visually identical`,
    severity: !passed ? "error" : "info",
  };
}

// ── Full quality scan ──────────────────────────────────────────────────────

export interface SlopContext {
  /** Path to the assembled video */
  videoPath: string;
  /** Directory containing step screenshots */
  screenshotsDir?: string;
  /** Number of steps in the plan */
  planSteps: number;
  /** Number of successfully completed steps */
  completedSteps?: number;
  /** Plan steps data (for selector/narration checks) */
  planStepsData?: Array<{ action: string; target?: string; narration?: string }>;
}

/**
 * Run all quality checks and produce a report.
 * This is the main entry point for post-pipeline quality gating.
 */
export function runSlopDetection(ctx: SlopContext): SlopReport {
  const checks: SlopCheck[] = [];

  // Probe the video
  const probe = probeVideo(ctx.videoPath);

  // File existence
  checks.push({
    name: "video-exists",
    passed: existsSync(ctx.videoPath),
    detail: existsSync(ctx.videoPath)
      ? `Video file: ${(probe.sizeBytes / 1024).toFixed(0)} KB`
      : "Video file does not exist",
    severity: existsSync(ctx.videoPath) ? "info" : "error",
  });

  if (!probe.valid) {
    checks.push({
      name: "video-valid",
      passed: false,
      detail: `ffprobe error: ${probe.error}`,
      severity: "error",
    });

    return {
      passed: false,
      checks,
      summary: "1/1 checks failed (video unreadable). Recommendation: abort",
      recommendation: "abort",
    };
  }

  // Post-production checks
  checks.push(checkAudioCoverage(probe));
  checks.push(checkVideoQuality(probe));

  // Screenshot-based checks
  if (ctx.screenshotsDir) {
    checks.push(checkScreenshotUniqueness(ctx.screenshotsDir));
    checks.push(checkScreenshotCoverage(ctx.screenshotsDir, ctx.planSteps));
    checks.push(checkStuckBrowser(ctx.screenshotsDir));
  }

  // Recording health checks
  if (ctx.completedSteps !== undefined) {
    checks.push(checkStepSuccessRate({
      planSteps: ctx.planSteps,
      completedSteps: ctx.completedSteps,
    }));
  }

  // Plan quality checks
  if (ctx.planStepsData) {
    checks.push(checkPlanSelectorQuality(ctx.planStepsData));
    checks.push(checkNarrationQuality(ctx.planStepsData));
  }

  // Summary
  const failedCount = checks.filter((c) => !c.passed).length;
  const errors = checks.filter((c) => c.severity === "error" && !c.passed);
  const warnings = checks.filter((c) => c.severity === "warn" && !c.passed);

  let recommendation: "pass" | "retry" | "abort";
  if (errors.length === 0) {
    recommendation = "pass";
  } else if (errors.length <= 2 && warnings.length <= 3) {
    recommendation = "retry";
  } else {
    recommendation = "abort";
  }

  return {
    passed: failedCount === 0,
    checks,
    summary: `${failedCount}/${checks.length} checks failed (${errors.length} error, ${warnings.length} warn). Recommendation: ${recommendation}`,
    recommendation,
  };
}
