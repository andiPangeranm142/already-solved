#!/usr/bin/env bash
# already-solved demo video — assembly (Phase 13)
# Builds video/demo.mp4 (1920x1080, 30fps, H.264, ~2:52) from:
#   - screen takes video/src/takes/R*.webm (real product, 25fps VP9)
#   - title/proof/close cards video/src/cards/*.png (PIL, design tokens)
#   - narration bed video/src/bed.wav (voice clone + clicks + S11 silence)
#   - subtitles video/demo-subtitles.srt (burned in, Inter)
# Shots (storyboard order): S1 R6b[12-18], S2 title, S3 R7, S4 R1, S5 R1,
# S6 R2, S7 R3, S8 R3, S9 R4, S10 R5, S11 R6b[5.5-22.5], S12 proof cards,
# S13 close. One 0.5s dissolve S11->S12; hard cuts elsewhere; 0.5s title fade-in.
# Lower thirds + baseline overlay (TRUE numbers: 5.3 = 7 - 1.7, see cards.py).
# Final mix normalized to about -14 LUFS (loudnorm two-pass). No music bed.
#
# NOTE (29 Nov 2026): the webm takes hold ~0.4-0.5 s fewer frames than their
# container duration (recording finalization gap), so R7/R5 trims end at the
# last frame PTS (10.40 / 18.28) and tpad makes up the shot length. The
# S11->S12 xfade offset is probed from the built pre-roll, never hardcoded,
# because an offset past the pre-roll end silently drops the proof/close
# shots (that bug cost run 1: 151.1 s instead of 172 s).
# Subtitle size: libass renders the SRT against a 384x288 PlayRes, so
# FontSize is scaled 1080/288 = 3.75x on the 1080p frame. FontSize=8 gives
# ~30 px glyphs (FontSize=28 gave ~105 px and covered the picture — the
# sound-off watch caught it in run 3). MarginV=19 gives ~70 px from the
# bottom edge. R1 is the run-6 retake (Shots 4+5 show 5 matches, true).
# tpad MUST use stop_mode=clone: the default stop_mode is "add", which pads
# with BLACK (run 3 + run 4 both shipped ~2-3.6 s of black at 7 shot
# boundaries; the round-1 boundary check at 35.9 s caught it).
set -euo pipefail
cd "$(dirname "$0")"

SRC=src
TAKES=$SRC/takes
CARDS=$SRC/cards

echo "=== 1. pre-roll: shots 1-11 ==="
/usr/bin/ffmpeg -v error -y \
  -i $TAKES/R6b.webm \
  -framerate 30 -loop 1 -t 6 -i $CARDS/title.png \
  -i $TAKES/R7.webm \
  -i $TAKES/R1.webm \
  -i $TAKES/R2.webm \
  -i $TAKES/R3.webm \
  -i $TAKES/R4.webm \
  -i $TAKES/R5.webm \
  -filter_complex "\
[0:v]trim=start=12:end=18,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p[v1]; \
[1:v]fps=30,scale=1920:1080,format=yuv420p,fade=t=in:st=0:d=0.5[v2]; \
[2:v]trim=start=2:end=10.40,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,tpad=stop_duration=3.60:stop_mode=clone[v3]; \
[3:v]trim=start=2:end=10.4,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,tpad=stop_duration=3.6:stop_mode=clone[v4]; \
[3:v]trim=start=10.4:end=27.84,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,tpad=stop_duration=2.56:stop_mode=clone[v5]; \
[4:v]trim=start=2.4:end=20.9,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,tpad=stop_duration=1.5:stop_mode=clone[v6]; \
[5:v]trim=start=3:end=13.7,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,tpad=stop_duration=1.3:stop_mode=clone[v7]; \
[5:v]trim=start=13.7:end=25.1,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,tpad=stop_duration=0.6:stop_mode=clone[v8]; \
[6:v]trim=start=3.3:end=21.3,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p[v9]; \
[7:v]trim=start=2.6:end=18.28,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,tpad=stop_duration=1.32:stop_mode=clone[v10]; \
[0:v]trim=start=5.5:end=22.5,setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p[v11]; \
[v1][v2][v3][v4][v5][v6][v7][v8][v9][v10][v11]concat=n=11:v=1:a=0[vout]" \
  -map "[vout]" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r 30 -an pre.mp4

PRE_DUR=$(/usr/bin/ffprobe -v error -show_entries format=duration -of csv=p=0 pre.mp4)
echo "pre-roll duration: $PRE_DUR s (expect 152.0)"
XFADE_OFF=$(python3 -c "print(f'{$PRE_DUR - 0.5:.3f}')")
echo "xfade offset: $XFADE_OFF"

echo "=== 2. proof cards + close + dissolve + overlays + subtitles ==="
/usr/bin/ffmpeg -v error -y \
  -i pre.mp4 \
  -framerate 30 -loop 1 -t 1 -i $CARDS/proof-0.png \
  -framerate 30 -loop 1 -t 1 -i $CARDS/proof-1.png \
  -framerate 30 -loop 1 -t 1 -i $CARDS/proof-2.png \
  -framerate 30 -loop 1 -t 7.5 -i $CARDS/proof-3.png \
  -framerate 30 -loop 1 -t 10 -i $CARDS/close.png \
  -i $CARDS/lt-shot1.png \
  -i $CARDS/lt-shot3.png \
  -i $CARDS/lt-shot5.png \
  -i $CARDS/lt-shot7.png \
  -i $CARDS/baseline-shot10.png \
  -i $CARDS/lt-shot11.png \
  -filter_complex "\
[1:v]fps=30,scale=1920:1080,format=yuv420p[p0]; \
[2:v]fps=30,scale=1920:1080,format=yuv420p[p1]; \
[3:v]fps=30,scale=1920:1080,format=yuv420p[p2]; \
[4:v]fps=30,scale=1920:1080,format=yuv420p[p3]; \
[5:v]fps=30,scale=1920:1080,format=yuv420p[v13]; \
[p0][p1][p2][p3]concat=n=4:v=1:a=0,settb=AVTB[proof]; \
[0:v]settb=AVTB[pre_tb]; \
[pre_tb][proof]xfade=transition=fade:duration=0.5:offset=$XFADE_OFF[pre2]; \
[pre2][v13]concat=n=2:v=1:a=0[base]; \
[base][6:v]overlay=0:0:enable='between(t,1,5.5)'[o1]; \
[o1][7:v]overlay=0:0:enable='between(t,14,23)'[o2]; \
[o2][8:v]overlay=0:0:enable='between(t,40,55)'[o3]; \
[o3][9:v]overlay=0:0:enable='between(t,79,87)'[o4]; \
[o4][10:v]overlay=0:0:enable='between(t,118,135)'[o5]; \
[o5][11:v]overlay=0:0:enable='between(t,143,151)'[o6]; \
[o6]subtitles=demo-subtitles.srt:fontsdir=src/fonts:force_style='FontName=Inter,FontSize=8,PrimaryColour=&HFFFFFF,OutlineColour=&H000000,BorderStyle=1,Outline=0.5,Alignment=2,MarginV=19'[vout]" \
  -map "[vout]" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r 30 -an demo-nomix.mp4

echo "=== 3. loudnorm measure (bed) ==="
MEASURED=$(/usr/bin/ffmpeg -v info -i $SRC/bed.wav -vn -af "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json" -f null - 2>&1 | sed -n '/\[Parsed_loudnorm/,/\]/p')
echo "$MEASURED"
I=$(echo "$MEASURED" | grep '"input_i"' | sed 's/.*: *"\([^"]*\)".*/\1/')
TP=$(echo "$MEASURED" | grep '"input_tp"' | sed 's/.*: *"\([^"]*\)".*/\1/')
LRA=$(echo "$MEASURED" | grep '"input_lra"' | sed 's/.*: *"\([^"]*\)".*/\1/')
THRESH=$(echo "$MEASURED" | grep '"input_thresh"' | sed 's/.*: *"\([^"]*\)".*/\1/')
OFFSET=$(echo "$MEASURED" | grep '"target_offset"' | sed 's/.*: *"\([^"]*\)".*/\1/')
echo "measured: I=$I TP=$TP LRA=$LRA thresh=$THRESH offset=$OFFSET"

echo "=== 4. mux + loudnorm DYNAMIC pass (linear capped at -15.9 LUFS by the bed's 1.0 peaks; dynamic hits -14) ==="
/usr/bin/ffmpeg -v error -y -i demo-nomix.mp4 -i $SRC/bed.wav \
  -filter_complex "[1:a]loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$I:measured_TP=$TP:measured_LRA=$LRA:measured_thresh=$THRESH:offset=$OFFSET:linear=false[aout]" \
  -map 0:v -map "[aout]" -c:v copy -c:a aac -b:a 192k -shortest demo.mp4

echo "=== done ==="
/usr/bin/ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,width,height,r_frame_rate -of default=noprint_wrappers=1 demo.mp4
