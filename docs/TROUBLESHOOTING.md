# Troubleshooting AI-Physio

Start with [local health](http://127.0.0.1:8765/api/health) in the same browser as the app. A working build returns `status: ok` with `frontend` and `model` both true. If the API works, try **Try demo** before troubleshooting hardware.

## Installation and startup

| Symptom | First checks |
|---|---|
| Setup cannot find Python | On Windows run `py -3.11 --version`. On Linux or macOS run `python3.11 --version`. Install Python 3.11 with venv support. The installer uses `.studio` independently of older project environments. |
| Scripts cannot run in PowerShell | Use an approved PowerShell session on a trusted checkout. For an already installed build, run `.\.studio\Scripts\python.exe -u app.py` from the root. No system-wide policy change is needed. |
| npm fails, engine warning or missing npm | Check `node --version` and `npm.cmd --version` in a new Windows terminal. Prefer Node 24 LTS. Rerun setup after switching versions. |
| Model download or checksum failure | Check network access to storage.googleapis.com and the active trust store. Restore the locked package tree with setup. [assets.py](../scripts/assets.py) rejects an unexpected digest. Keep verification enabled. |
| Address in use | Check for a running instance. Stop your own previous server or choose an unused `PHYSIO_PORT`. The Vite development proxy assumes port 8765. |
| Missing assets, 503 or old client after an upgrade | If the build just changed, select **Reload page** to reopen the same URL. If files are still missing, rerun setup, restart Python and hard reload. Confirm that `frontend/dist/index.html` and `frontend/dist/vision` exist. A source HTML file opened directly from disk cannot reach the app. |
| Connection unavailable or 403 | Start the local service. Use the link printed by the launcher. Keep the same 127.0.0.1 or localhost origin for the full session and allow cookies. Disable remote proxies for loopback. |
| Database initialization fails | Stop extra instances. Check free space, local directory permissions and distinct source/destination paths. Keep the old database and all sidecars intact. Use the [copy recovery procedure](DEPLOYMENT.md). |

## Camera and feedback

- **Permission denied** means the page or browser lacks access. Enable camera access for the exact localhost origin and allow desktop browser camera access in OS privacy settings. Then reconnect. The app never needs microphone permission.
- **Unavailable or busy** can mean another app is using the device or the saved device was removed. Close that app, reconnect the camera or select the default input in Settings. Use **Try demo** without camera access.
- **Tracking worker or model startup failed** calls for a recent WebGL-capable browser with WebAssembly enabled. Check local assets and graphics support, then reload. Docker users should open the loopback URL in the host browser.
- **Start stays disabled** until the required landmarks remain stable in view. Read the setup list. Step back, check lighting, camera placement and the visible anatomical side. Mirroring only flips the preview. The app cannot reliably identify an incorrect camera orientation in every scene.
- **Motion range unclear** means calibration did not see enough change. Follow the on-screen timing for a comfortable movement. Stop if painful. Use a demo if a reliable signal cannot be obtained. No exercise target should override a personal care plan.
- **A rep was missed** can follow a partial return, a brief occlusion or a sudden landmark jump. Use **Inspect assessment** for the phase, tracked points, applied rule and timing. Reacquire the starting position. Holds need continuous visibility. Pause or loss interrupts an unfinished effort.
- **Text only** means there is no usable local speech service. Install a local English system voice, restart the browser and use **Test speaker**. Check mute, volume and OS output. **Playback blocked** can indicate the browser requires a user gesture. Press **Test speaker** once audio is enabled. The overlay works independently.
- **Low processing FPS** can occur under heavy load or on a power-saving profile. Close competing camera and compute tasks, leave the tab visible and compare inference with server round trip in the inspector. The camera preview can refresh faster than analysis.

## Sessions and privacy

A second tab cannot take over an active run. Close the first stream, then reconnect. Open an unfinished run from **History**. Verify the selected profile and source filter. Demo history is separate. On reconnect, completed checkpoints survive, unfinished movement starts again and active time since the last save can be lost on a crash.

Guest history depends on the original guest cookie. Different browser profiles, clearing site data and using localhost in place of 127.0.0.1 can all change which history appears. Use the original local account for imported sessions. For a new installation the source must exist before the first startup of a new destination. No account recovery email is sent.

When reporting a bug, share the revision, OS, browser, route pattern, mode, exercise and steps with synthetic data. Remove cookies, email addresses, database paths, camera images and session IDs. Playwright recordings, traces, snapshots and downloaded reports can contain sensitive information.
