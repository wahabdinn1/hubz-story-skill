#!/usr/bin/env python3
"""
Mix background music and sound effects into a video with optional sidechain ducking.

Adapted from Digital Samba's `claude-code-video-toolkit/tools/addmusic.py` (MIT License)
for standalone local mixing inside `hubz-story-skill` (zero external API dependencies).

Usage:
    # Video + audio mix:
    python .agents/skills/hubz-story-skill/scripts/addmusic.py \
      -i video.mp4 -m music.wav --music-volume 0.24 \
      --duck --duck-ratio 2.5 --duck-attack 40 --duck-release 650 \
      --events sfx_events.json -o out_mixed.mp4

    # Audio-only mix (outputs 48 kHz stereo PCM WAV for master_mux.py):
    python .agents/skills/hubz-story-skill/scripts/addmusic.py \
      --speech audio/narration.mp3 -m audio/music.wav --music-volume 0.24 \
      --duck --duck-ratio 2.5 --duck-attack 40 --duck-release 650 \
      --voice-pocket --low-end-guard --events audio/sfx_events.json \
      -o audio/final_mix.wav
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from win_encoding import ensure_utf8_output


def parse_args(argv=None):
    parser = argparse.ArgumentParser(
        description="Mix local background music and SFX into a video with optional sidechain ducking",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--input", "-i", type=str, default=None, help="Input video file path (omit with --speech to output audio-only final_mix.wav)")
    parser.add_argument("--output", "-o", type=str, required=True, help="Output video or WAV audio file path")
    parser.add_argument("--duration", type=float, default=None, help="Optional mix duration in seconds (default: input video or speech duration)")
    parser.add_argument("--music", "-m", type=str, default=None, help="Optional background music audio file path (omit for pure-ambience/horror mixes)")
    parser.add_argument("--music-volume", type=float, default=0.15, help="Music volume level 0.0-1.0 (default: 0.15)")
    parser.add_argument("--original-volume", type=float, default=1.0, help="Original audio volume level 0.0-1.0 (default: 1.0)")
    parser.add_argument("--fade-in", type=float, default=0.0, help="Music fade-in duration in seconds (default: 0)")
    parser.add_argument("--fade-out", type=float, default=0.0, help="Music fade-out duration in seconds (default: 0)")
    parser.add_argument("--json", action="store_true", help="Output result as JSON")
    parser.add_argument("--dry-run", action="store_true", help="Show planned mix without writing output")
    parser.add_argument("--duck", action="store_true", help="Duck background music under speech via FFmpeg sidechaincompress")
    parser.add_argument("--speech", help="Isolated narration audio replacing original audio and controlling --duck")
    parser.add_argument("--beats", type=Path, default=None, help="Optional beats.json to resolve lineId-based event timings")
    parser.add_argument("--events", type=Path, help="JSON array of {path, atSeconds|lineId, gain, loop, duration, fadeIn, fadeOut, pan, lowpassHz, highpassHz}")
    parser.add_argument("--duck-threshold", type=float, default=0.03, help="Sidechain threshold 0.000976-1 (default: 0.03)")
    parser.add_argument("--duck-ratio", type=float, default=8.0, help="Compression ratio 1-20 (default: 8)")
    parser.add_argument("--duck-attack", type=float, default=20.0, help="Attack in ms (default: 20)")
    parser.add_argument("--duck-release", type=float, default=400.0, help="Release in ms (default: 400)")
    parser.add_argument("--voice-pocket", action="store_true", help="Carve a gentle -3.5 dB 300Hz-4kHz EQ pocket in music for clear narration")
    parser.add_argument("--low-end-guard", action="store_true", help="Apply Opuscar phone-speaker low-end balance (36Hz HPF + gentle 95Hz trim) on music")
    return parser.parse_args(argv)


def get_media_duration(file_path: str) -> float | None:
    try:
        result = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(file_path)],
            capture_output=True,
            text=True,
        )
        if result.returncode == 0:
            return float(result.stdout.strip())
    except (FileNotFoundError, ValueError):
        pass
    return None


def has_audio(path: str) -> bool:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "json", str(path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return any(s["codec_type"] == "audio" for s in json.loads(result.stdout)["streams"])


def finite(value, label, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError(f"{label} must be a finite number between {low} and {high}")
    return value


def load_beats_map(beats_path: Path | None) -> dict[int, tuple[float, float]]:
    if beats_path is None:
        return {}
    beats_path = Path(beats_path)
    if not beats_path.is_file():
        raise ValueError(f"Beats file not found: {beats_path}")
    data = json.loads(beats_path.read_text(encoding="utf-8-sig"))
    if isinstance(data, list):
        items = data
    elif isinstance(data, dict):
        items = data.get("lines") if isinstance(data.get("lines"), list) else data.get("beats")
    else:
        items = None
    if not isinstance(items, list):
        raise ValueError(f"Beats file has no lines/beats array: {beats_path}")
    mapping: dict[int, tuple[float, float]] = {}
    for idx, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        line_val = item.get("line", item.get("id", idx + 1))
        start_val = item.get("start", item.get("startSec"))
        end_val = item.get("end", item.get("endSec"))
        if isinstance(line_val, bool) or not isinstance(line_val, int):
            raise ValueError(f"Invalid line identifier in beats file: {line_val}")
        if start_val is None or end_val is None:
            raise ValueError(f"Missing start/end timestamps for line {line_val} in {beats_path}")
        mapping[line_val] = (float(start_val), float(end_val))
    return mapping


def _resolve_event_path(events_dir: Path, raw_path: str) -> Path:
    cand = (events_dir / raw_path).resolve()
    if cand.is_file():
        return cand
    cwd_cand = (Path.cwd() / raw_path).resolve()
    if cwd_cand.is_file():
        return cwd_cand
    raise ValueError(f"Effect file not found: {cand}")


def load_events(path, duration, beats_path: Path | None = None):
    if path is None:
        return []
    path = Path(path)
    events = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(events, list) or len(events) > 128:
        raise ValueError("events must be an array of at most 128 sound effects")
    beats_map = load_beats_map(beats_path)
    normalized = []
    for event in events:
        if not isinstance(event, dict) or not isinstance(event.get("path"), str) or not event["path"].strip():
            raise ValueError("Each effect needs a path and timing (atSeconds or lineId)")
        effect = _resolve_event_path(path.parent, event["path"].strip())
        if not has_audio(str(effect)):
            raise ValueError(f"Effect has no audio: {effect}")
        if "lineId" in event or "line" in event:
            line_raw = event.get("lineId", event.get("line"))
            if isinstance(line_raw, bool) or not isinstance(line_raw, int):
                raise ValueError(f"lineId must be an integer, got: {line_raw}")
            if not beats_map:
                raise ValueError("--beats <beats.json> is required when sfx_events.json uses lineId")
            if line_raw not in beats_map:
                raise ValueError(f"lineId {line_raw} not found in {beats_path}")
            anchor = event.get("anchor", "start")
            if anchor not in ("start", "end"):
                raise ValueError(f"anchor must be 'start' or 'end', got: {anchor}")
            offset = finite(event.get("offsetSec", 0.0), "offsetSec", -duration, duration)
            start_t, end_t = beats_map[line_raw]
            raw_at = (start_t if anchor == "start" else end_t) + offset
        else:
            raw_at = event.get("atSeconds")
        loop_val = event.get("loop", False)
        if not isinstance(loop_val, bool):
            raise ValueError("event loop must be a boolean")
        dur_val = None
        if event.get("duration") is not None:
            dur_val = finite(event["duration"], "event duration", 0.01, duration)
        elif loop_val:
            raise ValueError("event duration is required when loop is true")
        fade_in = finite(event.get("fadeIn", 0.0), "fadeIn", 0.0, 60.0) if event.get("fadeIn") is not None else 0.0
        fade_out = finite(event.get("fadeOut", 0.0), "fadeOut", 0.0, 60.0) if event.get("fadeOut") is not None else 0.0
        lowpass_hz = finite(event["lowpassHz"], "lowpassHz", 80.0, 20000.0) if event.get("lowpassHz") is not None else None
        highpass_hz = finite(event["highpassHz"], "highpassHz", 20.0, 12000.0) if event.get("highpassHz") is not None else None
        pan_val = finite(event.get("pan", 0.0), "pan", -1.0, 1.0) if event.get("pan") is not None else 0.0
        item = {
            "path": str(effect),
            "atSeconds": finite(raw_at, "atSeconds", 0, duration - 0.001),
            "gain": finite(event.get("gain", 1), "effect gain", 0, 4),
        }
        if loop_val:
            item["loop"] = True
        if dur_val is not None:
            item["duration"] = dur_val
        if fade_in > 0.0:
            item["fadeIn"] = fade_in
        if fade_out > 0.0:
            item["fadeOut"] = fade_out
        if lowpass_hz is not None:
            item["lowpassHz"] = lowpass_hz
        if highpass_hz is not None:
            item["highpassHz"] = highpass_hz
        if pan_val != 0.0:
            item["pan"] = pan_val
        normalized.append(item)
    return normalized


def build_mix_command(
    video_path,
    music_path,
    output_path,
    *,
    original_volume=1.0,
    music_volume=0.15,
    fade_in=0.0,
    fade_out=0.0,
    video_duration=None,
    duck=False,
    speech=None,
    events=None,
    threshold=0.03,
    ratio=8.0,
    attack=20.0,
    release=400.0,
    voice_pocket=False,
    low_end_guard=False,
):
    if video_path is None and not speech:
        raise ValueError("--speech is required when --input video is omitted")
    primary_media = video_path if video_path is not None else speech
    duration = finite(video_duration or get_media_duration(str(primary_media)), "video duration", 0.001, 86400)
    for label, value, low, high in [
        ("original volume", original_volume, 0, 1),
        ("music volume", music_volume, 0, 1),
        ("fade in", fade_in, 0, duration),
        ("fade out", fade_out, 0, duration),
        ("threshold", threshold, 0.000976, 1),
        ("ratio", ratio, 1, 20),
        ("attack", attack, 0.01, 2000),
        ("release", release, 0.01, 9000),
    ]:
        finite(value, label, low, high)
    events = events or []
    if not isinstance(events, list) or len(events) > 128:
        raise ValueError("events must be an array of at most 128 sound effects")
    inputs = [video_path, music_path, speech, *[event["path"] for event in events]]
    if Path(output_path).resolve() in [Path(p).resolve() for p in inputs if p is not None]:
        raise ValueError("Output cannot replace an input")
    voice_audio = has_audio(str(speech or video_path))
    if (duck or speech) and not voice_audio:
        raise ValueError("--duck requires video audio or an audio file supplied with --speech")
    has_music = music_path is not None
    use_duck = bool(duck and has_music)
    if video_path is None:
        command = ["ffmpeg", "-y", "-v", "error", "-i", str(speech)]
        if has_music:
            command += ["-stream_loop", "-1", "-i", str(music_path)]
            event_start_index = 2
        else:
            event_start_index = 1
        voice_index = 0
    else:
        command = ["ffmpeg", "-y", "-v", "error", "-i", str(video_path)]
        if has_music:
            command += ["-stream_loop", "-1", "-i", str(music_path)]
        voice_index = 0
        if speech:
            voice_index = 2 if has_music else 1
            command += ["-i", str(speech)]
        if has_music:
            event_start_index = 3 if speech else 2
        else:
            event_start_index = 2 if speech else 1
    if has_music:
        music_filter = f"volume={music_volume},atrim=duration={duration},asetpts=PTS-STARTPTS"
        if low_end_guard:
            music_filter += ",highpass=f=36,bass=g=-2.5:f=95:w=0.9"
        if voice_pocket:
            music_filter += ",equalizer=f=1400:width_type=o:width=2.2:g=-3.5"
        if fade_in:
            music_filter += f",afade=t=in:d={fade_in}"
        if fade_out:
            music_filter += f",afade=t=out:st={duration - fade_out}:d={fade_out}"
        filters = [f"[1:a:0]{music_filter}[music]"]
    else:
        filters = [f"anullsrc=r=48000:cl=stereo,atrim=duration={duration}[bed]"]
    if voice_audio:
        filters.append(
            f"[{voice_index}:a:0]asetpts=PTS-STARTPTS,apad,atrim=duration={duration}"
            + (",asplit=2[voice][control]" if use_duck else "[voice]")
        )
    else:
        filters.append(f"anullsrc=r=48000:cl=stereo,atrim=duration={duration}[voice]")
    filters.append(f"[voice]volume={original_volume}[spoken]")
    if has_music:
        if use_duck:
            filters.append(
                f"[music][control]sidechaincompress=threshold={threshold}:ratio={ratio}:attack={attack}:release={release}[bed]"
            )
        else:
            filters.append("[music]anull[bed]")
    labels = ["[spoken]", "[bed]"]
    for i, event in enumerate(events):
        when = finite(event["atSeconds"], "atSeconds", 0, duration - 0.001)
        gain = finite(event.get("gain", 1), "effect gain", 0, 4)
        loop_val = bool(event.get("loop", False))
        dur_val = finite(event["duration"], "event duration", 0.01, duration) if event.get("duration") is not None else None
        if loop_val and dur_val is None:
            raise ValueError("event duration is required when loop is true")
        if loop_val:
            command += ["-stream_loop", "-1", "-i", str(event["path"])]
        else:
            command += ["-i", str(event["path"])]
        index = i + event_start_index
        chain = [f"[{index}:a:0]asetpts=PTS-STARTPTS"]
        if dur_val is not None:
            chain.append(f"atrim=0:{dur_val:.4f},asetpts=PTS-STARTPTS")
        if event.get("highpassHz") is not None:
            hp_hz = finite(event["highpassHz"], "highpassHz", 20.0, 12000.0)
            chain.append(f"highpass=f={hp_hz:g}")
        if event.get("lowpassHz") is not None:
            lp_hz = finite(event["lowpassHz"], "lowpassHz", 80.0, 20000.0)
            chain.append(f"lowpass=f={lp_hz:g}")
        if event.get("fadeIn") is not None:
            fi = finite(event["fadeIn"], "fadeIn", 0.0, 60.0)
            if fi > 0.0:
                chain.append(f"afade=t=in:d={fi:.4f}")
        if event.get("fadeOut") is not None:
            fo = finite(event["fadeOut"], "fadeOut", 0.0, 60.0)
            if fo > 0.0:
                clip_dur = dur_val if dur_val is not None else get_media_duration(str(event["path"]))
                if clip_dur and clip_dur > 0.0:
                    d_out = min(fo, clip_dur)
                    st_out = max(0.0, clip_dur - d_out)
                    chain.append(f"afade=t=out:st={st_out:.4f}:d={d_out:.4f}")
        chain.append(f"volume={gain}")
        if event.get("pan") is not None:
            pan_val = finite(event["pan"], "pan", -1.0, 1.0)
            if pan_val != 0.0:
                left = math.cos((pan_val + 1.0) * math.pi / 4.0)
                right = math.sin((pan_val + 1.0) * math.pi / 4.0)
                chain.append(f"aformat=sample_rates=48000:channel_layouts=mono,pan=stereo|c0={left:.5f}*c0|c1={right:.5f}*c0")
        chain.append(f"adelay={round(when * 1000)}:all=1")
        filters.append(",".join(chain) + f"[fx{i}]")
        labels.append(f"[fx{i}]")
    mixed = []
    for i, label in enumerate(labels):
        filters.append(f"{label}aformat=sample_rates=48000:channel_layouts=stereo[mix{i}]")
        mixed.append(f"[mix{i}]")
    filters.append("".join(mixed) + f"amix=inputs={len(mixed)}:normalize=0:duration=first,alimiter=limit=0.95:latency=1[out]")
    if video_path is None:
        ext = Path(output_path).suffix.lower()
        audio_codec = ["-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2"] if ext == ".wav" else ["-c:a", "aac", "-b:a", "256k"]
        return [
            *command,
            "-filter_complex",
            ";".join(filters),
            "-map",
            "[out]",
            *audio_codec,
            "-t",
            str(duration),
            str(output_path),
        ]
    return [
        *command,
        "-filter_complex",
        ";".join(filters),
        "-map",
        "0:v:0",
        "-map",
        "[out]",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-t",
        str(duration),
        "-movflags",
        "+faststart",
        str(output_path),
    ]


def mix_audio_with_video(video_path, music_path, output_path, *, verbose=True, **options) -> bool:
    if verbose:
        print("Mixing audio tracks...", file=sys.stderr)
    temporary = None
    try:
        command = build_mix_command(video_path, music_path, output_path, **options)
        output = Path(output_path)
        output.parent.mkdir(parents=True, exist_ok=True)
        fd, name = tempfile.mkstemp(prefix=f".{output.stem}-", suffix=output.suffix, dir=output.parent)
        os.close(fd)
        temporary = Path(name)
        command[-1] = str(temporary)
        subprocess.run(command, capture_output=True, text=True, encoding="utf-8", check=True)
        if temporary.stat().st_size == 0:
            raise ValueError("FFmpeg produced an empty output")
        os.replace(temporary, output)
        return True
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        print(f"Mix failed: {getattr(error, 'stderr', None) or error}", file=sys.stderr)
        return False
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main(argv=None):
    ensure_utf8_output()
    args = parse_args(argv)

    if not args.input and not args.speech:
        print("Error: --input video or --speech audio is required", file=sys.stderr)
        sys.exit(1)
    if args.input and not Path(args.input).exists():
        print(f"Error: Input file not found: {args.input}", file=sys.stderr)
        sys.exit(1)
    if args.speech and not Path(args.speech).exists():
        print(f"Error: Speech file not found: {args.speech}", file=sys.stderr)
        sys.exit(1)
    if args.music and not Path(args.music).exists():
        print(f"Error: Music file not found: {args.music}", file=sys.stderr)
        sys.exit(1)
    if args.beats and not Path(args.beats).exists():
        print(f"Error: Beats file not found: {args.beats}", file=sys.stderr)
        sys.exit(1)
    if not 0.0 <= args.music_volume <= 1.0:
        print("Error: --music-volume must be between 0.0 and 1.0", file=sys.stderr)
        sys.exit(1)
    if not 0.0 <= args.original_volume <= 1.0:
        print("Error: --original-volume must be between 0.0 and 1.0", file=sys.stderr)
        sys.exit(1)
    if not all(math.isfinite(f) and f >= 0 for f in (args.fade_in, args.fade_out)):
        print("Error: Fade values must be non-negative", file=sys.stderr)
        sys.exit(1)

    media_duration = args.duration if args.duration is not None else get_media_duration(args.input or args.speech)
    if not media_duration:
        print("Error: Could not determine input media duration", file=sys.stderr)
        sys.exit(1)

    try:
        events = load_events(args.events, media_duration, beats_path=args.beats)
        if args.events and Path(args.output).resolve() == args.events.resolve():
            raise ValueError("Output cannot replace the events JSON")
        build_mix_command(
            args.input,
            args.music,
            args.output,
            video_duration=media_duration,
            original_volume=args.original_volume,
            music_volume=args.music_volume,
            fade_in=args.fade_in,
            fade_out=args.fade_out,
            duck=args.duck,
            speech=args.speech,
            events=events,
            threshold=args.duck_threshold,
            ratio=args.duck_ratio,
            attack=args.duck_attack,
            release=args.duck_release,
            voice_pocket=args.voice_pocket,
            low_end_guard=args.low_end_guard,
        )
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        print(f"Error: {error}", file=sys.stderr)
        sys.exit(1)

    output_path = Path(args.output)
    verbose = not args.json
    primary_source = args.input or args.speech

    if args.dry_run:
        result = {
            "dry_run": True,
            "audio_only": args.input is None,
            "duck": args.duck,
            "events": events,
            "input": args.input,
            "speech": args.speech,
            "output": str(output_path),
            "duration": round(media_duration, 2),
            "music_file": args.music,
            "original_volume": args.original_volume,
            "music_volume": args.music_volume,
            "fade_in": args.fade_in,
            "fade_out": args.fade_out,
        }
        if args.json:
            print(json.dumps(result, indent=2))
        else:
            music_desc = args.music if args.music else "no-music (ambience/SFX only)"
            print(f"Dry run: mix {music_desc} with {primary_source} -> {output_path} ({media_duration:.2f}s)")
        return

    if not mix_audio_with_video(
        args.input,
        args.music,
        str(output_path),
        original_volume=args.original_volume,
        music_volume=args.music_volume,
        fade_in=args.fade_in,
        fade_out=args.fade_out,
        video_duration=media_duration,
        verbose=verbose,
        duck=args.duck,
        speech=args.speech,
        events=events,
        threshold=args.duck_threshold,
        ratio=args.duck_ratio,
        attack=args.duck_attack,
        release=args.duck_release,
        voice_pocket=args.voice_pocket,
        low_end_guard=args.low_end_guard,
    ):
        print("Error: Failed to mix audio", file=sys.stderr)
        sys.exit(1)

    output_duration = get_media_duration(str(output_path))
    result = {
        "success": True,
        "audio_only": args.input is None,
        "duck": args.duck,
        "events": events,
        "input": args.input,
        "speech": args.speech,
        "output": str(output_path),
        "duration": round(media_duration, 2),
        "music_file": args.music,
        "original_volume": args.original_volume,
        "music_volume": args.music_volume,
    }
    if output_duration:
        result["output_duration"] = round(output_duration, 2)
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(f"Background music added: {output_path}", file=sys.stderr)
        if output_duration:
            print(f"Duration: {output_duration:.2f}s", file=sys.stderr)


if __name__ == "__main__":
    main()
