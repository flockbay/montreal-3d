# The sounds

`public/sounds/street.webm` and `.m4a` hold every sound of the streets on one sheet; `app/villeray/driving/soundSheet.ts`
says where each one lies. The sources and their licence are in `public/licenses.txt`.

    RAW=/some/folder python3 grab.py 669623 18620 …     # the numbers in licenses.txt
    RAW=/some/folder python3 pack.py                    # needs numpy, scipy, soundfile, matplotlib and ffmpeg

`public/sounds/people.webm` and `.m4a` hold what people and bicycles sound like when something runs into them. `people.py`
packs them the same way, and writes `app/villeray/bustle/voiceSheet.ts`.

An engine loop is cut from a recording whose engine speed rises or falls. `engine.py` follows the firing of the
cylinders (lines on a spectrogram), plays the recording at the pace that keeps it even, and joins whole turns of the
engine. All loops of a car begin with the same stroke, so two of them blend without beating.
