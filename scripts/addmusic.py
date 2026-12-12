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
    parser.add_argument("--music", "-m", type=str, required=True, help="Existing music audio file path")
    parser.add_argument("--music-volume", type=float, default=0.15, help="Music volume level 0.0-1.0 (default: 0.15)")
    parser.add_argument("--original-volume", type=float, default=1.0, help="Original audio volume level 0.0-1.0 (default: 1.0)")
    parser.add_argument("--fade-in", type=float, default=0.0, help="Music fade-in duration in seconds (default: 0)")
    parser.add_argument("--fade-out", type=float, default=0.0, help="Music fade-out duration in seconds (default: 0)")
    parser.add_argument("--json", action="store_true", help="Output result as JSON")
    parser.add_argument("--dry-run", action="store_true", help="Show planned mix without writing output")
    parser.add_argument("--duck", action="store_true", help="Duck background music under speech via FFmpeg sidechaincompress")
    parser.add_argument("--speech", help="Isolated narration audio replacing original audio and controlling --duck")
    parser.add_argument("--events", type=Path, help="JSON array of {path, atSeconds, gain}; paths relative to JSON file")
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


def load_events(path, duration):
    if path is None:
        return []
    path = Path(path)
    events = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(events, list) or len(events) > 128:
        raise ValueError("events must be an array of at most 128 sound effects")
    normalized = []
    for event in events:
        if not isinstance(event, dict) or not isinstance(event.get("path"), str) or not event["path"].strip():
            raise ValueError("Each effect needs a path and atSeconds")
        effect = (path.parent / event["path"]).resolve()
        if not effect.is_file():
            raise ValueError(f"Effect file not found: {effect}")
        if not has_audio(str(effect)):
            raise ValueError(f"Effect has no audio: {effect}")
        normalized.append({
            "path": str(effect),
            "atSeconds": finite(event.get("atSeconds"), "atSeconds", 0, duration - 0.001),
            "gain": finite(event.get("gain", 1), "effect gain", 0, 4),
        })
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
    if video_path is None:
        command = ["ffmpeg", "-y", "-v", "error", "-i", str(speech), "-stream_loop", "-1", "-i", str(music_path)]
        voice_index = 0
        event_start_index = 2
    else:
        command = ["ffmpeg", "-y", "-v", "error", "-i", str(video_path), "-stream_loop", "-1", "-i", str(music_path)]
        voice_index = 0
        if speech:
            voice_index = 2
            command += ["-i", str(speech)]
        event_start_index = 3 if speech else 2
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
    if voice_audio:
        filters.append(
            f"[{voice_index}:a:0]asetpts=PTS-STARTPTS,apad,atrim=duration={duration}"
            + (",asplit=2[voice][control]" if duck else "[voice]")
        )
    else:
        filters.append(f"anullsrc=r=48000:cl=stereo,atrim=duration={duration}[voice]")
    filters.append(f"[voice]volume={original_volume}[spoken]")
    if duck:
        filters.append(
            f"[music][control]sidechaincompress=threshold={threshold}:ratio={ratio}:attack={attack}:release={release}[bed]"
        )
    else:
        filters.append("[music]anull[bed]")
    labels = ["[spoken]", "[bed]"]
    for i, event in enumerate(events):
        when = finite(event["atSeconds"], "atSeconds", 0, duration - 0.001)
        gain = finite(event.get("gain", 1), "effect gain", 0, 4)
        command += ["-i", str(event["path"])]
        index = i + event_start_index
        filters.append(f"[{index}:a:0]asetpts=PTS-STARTPTS,volume={gain},adelay={round(when * 1000)}:all=1[fx{i}]")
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
    if not Path(args.music).exists():
        print(f"Error: Music file not found: {args.music}", file=sys.stderr)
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
        events = load_events(args.events, media_duration)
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
            print(f"Dry run: mix {args.music} with {primary_source} -> {output_path} ({media_duration:.2f}s)")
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
