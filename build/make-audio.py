"""Records every word and sentence of the courses with Piper, an open-source offline voice, into
src/renderer/audio/<lang>/<id>.ogg plus src/renderer/audio/manifest.js (text -> file).

Only new texts are recorded, so a course change costs seconds. The recordings are committed, so building
the app needs none of this. Setup, once:

    python -m venv .tts
    .tts/Scripts/python -m pip install piper-tts soundfile numpy
    .tts/Scripts/python -m piper.download_voices es_ES-davefx-medium fr_FR-siwis-medium de_DE-thorsten-high --data-dir .tts/voices

Run:  node build/audio-texts.js > .tts/texts.json && .tts/Scripts/python build/make-audio.py .tts/texts.json .tts/voices
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
import soundfile as sf
from piper import PiperVoice, SynthesisConfig

# Voices and their licences. Every voice here allows commercial use; SIWIS asks for a credit (see Settings).
VOICES = {
    "es": "es_ES-davefx-medium",  # CC0
    "fr": "fr_FR-siwis-medium",  # CC BY 4.0, SIWIS French Speech Synthesis Database
    "de": "de_DE-thorsten-high",  # CC0, Thorsten-Voice
}
OUT = pathlib.Path(__file__).resolve().parent.parent / "src" / "renderer" / "audio"


def file_id(lang, text):
    return hashlib.sha1(f"{lang}|{text}".encode("utf-8")).hexdigest()[:12]


def main(texts_path, voices_dir):
    texts = json.loads(pathlib.Path(texts_path).read_text(encoding="utf-8"))
    manifest = {}
    made = 0
    for lang, items in texts.items():
        voice = PiperVoice.load(str(pathlib.Path(voices_dir) / f"{VOICES[lang]}.onnx"))
        # A little slower than the voice's default, which suits learners; no randomness between runs.
        config = SynthesisConfig(length_scale=1.08, noise_scale=0.5, noise_w_scale=0.6)
        folder = OUT / lang
        folder.mkdir(parents=True, exist_ok=True)
        manifest[lang] = {}
        for text in items:
            name = f"{file_id(lang, text)}.ogg"
            manifest[lang][text] = f"{lang}/{name}"
            target = folder / name
            if target.exists():
                continue
            spoken = text.replace("…", "").strip()
            chunks = list(voice.synthesize(spoken, syn_config=config))
            audio = np.concatenate([c.audio_int16_array for c in chunks])
            rate = chunks[0].sample_rate
            # A short silence at the start, so the first sound is never clipped by the audio device waking up.
            audio = np.concatenate([np.zeros(int(rate * 0.06), dtype=np.int16), audio])
            sf.write(str(target), audio, rate, format="OGG", subtype="VORBIS")
            made += 1
        # Recordings for texts that left the course are removed.
        keep = {pathlib.Path(p).name for p in manifest[lang].values()}
        for old in folder.glob("*.ogg"):
            if old.name not in keep:
                old.unlink()
    # A module, because the window cannot fetch() files; only import them.
    (OUT / "manifest.js").write_text("export default " + json.dumps(manifest, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"recorded {made} new, {sum(len(v) for v in manifest.values())} in total")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
