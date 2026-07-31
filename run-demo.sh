#!/bin/bash
# run-demo.sh — Run one ShowZo demo from a plan JSON file
# Usage: bash run-demo.sh <plan.json> <output.mp4>

set -uo pipefail

PLAN_FILE="$1"
OUTPUT_FILE="$2"
SESSION_DIR="/tmp/showzo-demo-$(date +%s)"

mkdir -p "$SESSION_DIR"/{screenshots,audio}
echo "Session: $SESSION_DIR"

# Read plan
TITLE=$(python3 -c "import json; print(json.load(open('$PLAN_FILE'))['title'])")
echo "Demo: $TITLE"

STEPS=$(python3 -c "
import json
plan = json.load(open('$PLAN_FILE'))
for i, s in enumerate(plan['steps']):
    print(f'{i}|{s[\"action\"]}|{s.get(\"target\",\"\")}|{s.get(\"value\",\"\")}|{s[\"narration\"]}')
")

IFS=$'\n'
STEP_NUM=0
SCREENSHOTS=()
for step in $STEPS; do
    IFS='|' read -r idx action target value narration <<< "$step"
    STEP_NUM=$((idx + 1))
    PAD=$(printf "%03d" $STEP_NUM)
    SHOT="$SESSION_DIR/screenshots/step_$PAD.png"

    echo "  [$STEP_NUM] $action: $target"

    case "$action" in
        navigate)
            timeout 15 agent-browser open "$target" 2>/dev/null || echo "  ⚠ navigate failed"
            sleep 1
            ;;
        scroll)
            timeout 8 agent-browser scroll down "${value:-500}" 2>/dev/null || echo "  ⚠ scroll failed"
            sleep 0.5
            ;;
        click)
            timeout 8 agent-browser click "$target" 2>/dev/null || echo "  ⚠ click failed"
            sleep 1
            ;;
        wait)
            timeout 10 agent-browser wait "${value:-2000}" 2>/dev/null || echo "  ⚠ wait failed"
            ;;
        type)
            timeout 8 agent-browser type "$target" "${value:-}" 2>/dev/null || echo "  ⚠ type failed"
            sleep 1
            ;;
        *)  echo "  ⚠ unknown action: $action"
            ;;
    esac

    # Screenshot after each action
    timeout 8 agent-browser screenshot "$SHOT" 2>/dev/null && SCREENSHOTS+=("$SHOT") || echo "  ⚠ screenshot failed"
done

echo ""
echo "Screenshots: ${#SCREENSHOTS[@]}"

# Slop detection
echo ""
echo "--- Slop Detection ---"
UNIQUE=$(python3 /home/workspace/Skills/showzo-video/scripts/slop-detector.py "$SESSION_DIR/screenshots" 3.0 2>&1)
echo "$UNIQUE"

# Get unique indices
UNIQUE_IDX=$(echo "$UNIQUE" | tail -1)
echo "Unique indices: $UNIQUE_IDX"

# Filter screenshots and get their narrations
python3 -c "
import json
plan = json.load(open('$PLAN_FILE'))
indices = $UNIQUE_IDX
for i in indices:
    pad = '%03d' % (i + 1)
    step = plan['steps'][i]
    print(f'{pad}|{step[\"narration\"]}')
" > "$SESSION_DIR/unique_steps.txt"

echo ""
echo "--- Narration (TTS) ---"
mkdir -p "$SESSION_DIR/audio"
TIMING_FILE="$SESSION_DIR/timings.txt"
> "$TIMING_FILE"

CUMULATIVE=0
while IFS='|' read -r pad narration; do
    AUDIO_FILE="$SESSION_DIR/audio/${pad}.mp3"
    echo "  TTS: [$pad] ${narration:0:50}..."
    
    # Try edge-tts with timeout, fallback to silence
    timeout 20 edge-tts --voice en-US-JennyNeural --text "$narration" --write-media "$AUDIO_FILE" 2>/dev/null || {
        echo "  ⚠ TTS failed, generating silence"
        timeout 10 ffmpeg -y -f lavfi -i anullsrc=r=44100:cl=mono -t 3 -q:a 9 -acodec libmp3lame "$AUDIO_FILE" 2>/dev/null
    }
    
    # Get duration
    DUR=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$AUDIO_FILE" 2>/dev/null || echo "3")
    DUR_MS=$(echo "$DUR * 1000" | bc | cut -d. -f1)
    echo "$pad|$AUDIO_FILE|$DUR_MS|$CUMULATIVE" >> "$TIMING_FILE"
    CUMULATIVE=$((CUMULATIVE + DUR_MS + 300))
done < "$SESSION_DIR/unique_steps.txt"

TOTAL_AUDIO_MS=$CUMULATIVE
echo "  Total audio: $((TOTAL_AUDIO_MS / 1000))s"

# Assembly
echo ""
echo "--- Assembly ---"

# Build audio concat file
> "$SESSION_DIR/audio_concat.txt"
LAST_END=0
while IFS='|' read -r pad audio_file dur_ms start_ms; do
    GAP=$((start_ms - LAST_END))
    if [ "$GAP" -gt 50 ]; then
        SILENCE="$SESSION_DIR/silence_${pad}.wav"
        timeout 10 ffmpeg -y -f lavfi -i anullsrc=r=44100:cl=mono -t $(echo "scale=3; $GAP/1000" | bc) "$SILENCE" 2>/dev/null
        echo "file '$SILENCE'" >> "$SESSION_DIR/audio_concat.txt"
    fi
    echo "file '$audio_file'" >> "$SESSION_DIR/audio_concat.txt"
    LAST_END=$((start_ms + dur_ms))
done < "$TIMING_FILE"

# Concat audio
timeout 30 ffmpeg -y -f concat -safe 0 -i "$SESSION_DIR/audio_concat.txt" -acodec pcm_s16le -ac 1 -ar 44100 "$SESSION_DIR/full_audio.wav" 2>/dev/null

# Build video concat file
> "$SESSION_DIR/video_concat.txt"
while IFS='|' read -r pad audio_file dur_ms start_ms; do
    IMG="$SESSION_DIR/screenshots/step_${pad}.png"
    DUR_SEC=$(echo "scale=2; $dur_ms/1000" | bc)
    if [ -f "$IMG" ]; then
        echo "file '$IMG'" >> "$SESSION_DIR/video_concat.txt"
        echo "duration $DUR_SEC" >> "$SESSION_DIR/video_concat.txt"
    fi
done < "$TIMING_FILE"

# Add last frame again with 0 duration (required by concat demuxer)
LAST_IMG=$(tail -2 "$SESSION_DIR/video_concat.txt" | head -1 | sed "s/file '//" | sed "s/'//")
if [ -n "$LAST_IMG" ]; then
    echo "file '$LAST_IMG'" >> "$SESSION_DIR/video_concat.txt"
    echo "duration 0.1" >> "$SESSION_DIR/video_concat.txt"
fi

# Final encode
timeout 60 ffmpeg -y -f concat -safe 0 -i "$SESSION_DIR/video_concat.txt" \
    -i "$SESSION_DIR/full_audio.wav" \
    -c:v libx264 -preset fast -crf 23 -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -pix_fmt yuv420p \
    -c:a aac -b:a 128k \
    -shortest -movflags +faststart \
    "$OUTPUT_FILE" 2>/dev/null

# Check result
if [ -f "$OUTPUT_FILE" ]; then
    SIZE=$(stat -c%s "$OUTPUT_FILE" 2>/dev/null || stat -f%z "$OUTPUT_FILE" 2>/dev/null)
    DUR=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$OUTPUT_FILE" 2>/dev/null)
    echo "  Output: $OUTPUT_FILE ($((SIZE/1024)) KB, ${DUR%.*}s)"
    
    # Report uniqueness
    echo ""
    echo "=== Uniqueness Report ==="
    python3 /home/workspace/Skills/showzo-video/scripts/slop-detector.py "$SESSION_DIR/screenshots" 1.0 2>&1
else
    echo "  ✗ Assembly failed"
    exit 1
fi

echo ""
echo "✅ Done: $OUTPUT_FILE"
