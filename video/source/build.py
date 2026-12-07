"""Applies scene tweaks, then encodes each scene with its voice clip and joins them into one MP4 plus an SRT."""
import json
import os
import subprocess
import sys
from pathlib import Path

here = Path(__file__).parent
ff = Path(os.environ["APPDATA"]) / "com.babarify.bdm/tools/ffmpeg"
ffmpeg, ffprobe = str(ff / "ffmpeg.exe"), str(ff / "ffprobe.exe")
out_dir = Path(r"E:\Babarify Download Manager\video")
out_dir.mkdir(exist_ok=True)
seg_dir = here / "segments"
seg_dir.mkdir(exist_ok=True)
scenes = json.loads((here / "scenes.json").read_text(encoding="utf-8"))

LEAD, TAIL, FADE = 0.5, 0.8, 0.3


def duration(path):
    return float(subprocess.check_output([ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], text=True))


def stamp(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


listing, srt, clock = [], [], 0.0
for n, s in enumerate(scenes, 1):
    wav = here / "audio" / f"{s['id']}.wav"
    png = here / "frames" / f"{s['id']}.png"
    seg = seg_dir / f"{s['id']}.mp4"
    voice = duration(wav)
    total = LEAD + voice + TAIL
    delay = int(LEAD * 1000)
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-loop", "1", "-framerate", "30", "-i", str(png), "-i", str(wav),
        "-filter_complex",
        f"[0:v]fade=t=in:st=0:d={FADE},fade=t=out:st={total - FADE:.3f}:d={FADE},format=yuv420p[v];"
        f"[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay={delay}|{delay},apad=whole_dur={total:.3f}[a]",
        "-map", "[v]", "-map", "[a]", "-t", f"{total:.3f}", "-r", "30",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-tune", "stillimage", "-c:a", "aac", "-b:a", "160k", str(seg),
    ], check=True)
    listing.append(f"file '{seg.as_posix()}'")
    caption = s.get("cap") or s["say"]
    srt.append(f"{n}\n{stamp(clock + LEAD)} --> {stamp(clock + LEAD + voice)}\n{caption}\n")
    clock += total
    print("encoded", s["id"], round(total, 1), flush=True)

(here / "list.txt").write_text("\n".join(listing) + "\n", encoding="utf-8")
mp4 = out_dir / "BDM-how-to-install-and-use.mp4"
subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(here / "list.txt"), "-c", "copy", "-movflags", "+faststart", str(mp4)], check=True)
(out_dir / "BDM-how-to-install-and-use.srt").write_text("\n".join(srt), encoding="utf-8")
print(mp4, round(mp4.stat().st_size / 1e6, 1), "MB", round(duration(mp4), 1), "s")
sys.stdout.flush()
