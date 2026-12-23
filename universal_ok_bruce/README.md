# Universal OK (Bruce)

Port of the `projector_ok` Flipper FAP to [Bruce firmware](https://github.com/BruceDevices/firmware).
Sends the OK/Enter button of 61 projector and 102 TV remotes (from Flipper-IRDB), most
common brands first, e.g. to confirm an "Allow screen mirroring?" prompt without the remote.

Single file, no extra files on the SD card (a temporary file in internal flash is used while
sending and removed on exit): copy `universal_ok.js` to the device and run it
from the JS interpreter.

| State | Wheel / Prev-Next | OK | Back |
|---|---|---|---|
| Start | Beamer / TV / both | start | exit |
| Sending | pause between codes (0-1500 ms, default 40) | pause (may need a second click) | pause |
| Paused | previous / next code | menu: send again, resume, start screen | start screen |

Rebuild after changing `../signals.h` or `tools/app.js`:

```sh
python3 tools/build.py <flipperzero-firmware>
```

IR output pin: Bruce's IR TX setting.
