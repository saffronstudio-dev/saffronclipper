![Saffron Clipper](docs/banner.png)

# Saffron Clipper

**Local, open-source AI video clipper for Windows, Mac, and Linux.**  
Turn long YouTube, Twitch, Kick streams, or local MP4s into captioned 9:16 Shorts and Reels. Everything runs on your own computer — no account, no subscription, no cloud upload.

🌐 **Website:** https://saffronstudio-dev.github.io/saffronclipper/  
📦 **Latest Release:** https://github.com/saffronstudio-dev/saffronclipper/releases/latest

---

## Install & Run

### 1. Windows — 1-Click Installer (Recommended)
1. Download [`SaffronClipper-Setup.bat`](https://github.com/saffronstudio-dev/saffronclipper/releases/latest/download/SaffronClipper-Setup.bat) (or download & extract the repo **ZIP**).
2. Double-click **`SaffronClipper-Setup.bat`**.
3. It automatically sets up Python, FFmpeg, and dependencies, creates a **`SaffronClipper`** shortcut on your Desktop, and opens `http://127.0.0.1:8770` in your browser.

### 2. Windows — CMD / PowerShell
```bat
git clone https://github.com/saffronstudio-dev/saffronclipper.git
cd saffronclipper
SaffronClipper-Setup.bat
```

<details>
<summary>Manual Python setup (if Python 3.10–3.13 and FFmpeg are already installed)</summary>

```bat
git clone https://github.com/saffronstudio-dev/saffronclipper.git
cd saffronclipper
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Open `http://127.0.0.1:8770` in your browser.

</details>

### 3. Mac / Linux
```bash
git clone https://github.com/saffronstudio-dev/saffronclipper.git
cd saffronclipper
bash run.sh
```

### 4. Using an AI Coding Agent
Copy the prompt in [docs/SAFFRONCLIPPER-AGENT-SETUP-PROMPT.txt](docs/SAFFRONCLIPPER-AGENT-SETUP-PROMPT.txt) into Claude Code, Cursor, or Codex CLI to let it install and launch the app for you.

---

## Start, Stop & Update
- **Start:** Double-click **`SaffronClipper`** on your Desktop (or run `python app.py`).
- **Stop:** Close the minimized `SaffronClipper` terminal window (or press `Ctrl + C`).
- **Update:** Click **Update now** on the in-app banner when a new version is available, or run `git pull`.

---

## Features

| Area | Capability | Details |
| :--- | :--- | :--- |
| **AI Detection** | **Fast & Deep Scoring** | Audio spikes, speech cues, optical-flow motion, and optional Ollama or Cloud AI (`0–99` score) |
| **AI Detection** | **Long Stream Range** | Pick exact `h:mm:ss` ranges on 2+ hour VODs instead of downloading full multi-hour files |
| **Pro Editor** | **9:16 Studio & Framing** | Live preview, timeline trim/split/duplicate, undo/redo, 11 layouts, and drag-and-resize Facecam Frames |
| **Captions** | **23 Styles & 10 Fonts** | 1:1 preview-to-export sync (`Saffron Glow`, `Podcast Pill`, `Neon Ice`, `Bloodline`, `Hormozi`, `MrBeast`, etc.) |
| **Captions** | **53+ Languages & Hinglish** | Auto Hindi-to-Hinglish transliteration, word-level timing edits, and `.srt` / `.vtt` export |
| **Live & Remote** | **Live Chat-Spike Clipper** | Real-time Twitch/YouTube Live hype clipping + optional Wi-Fi phone remote (`Start-SaffronClipper-Phone.bat`) |
| **Performance** | **Hardware Acceleration** | Auto-uses NVIDIA CUDA/NVENC, Apple VideoToolbox, AMD AMF, Intel QSV, or multi-core CPU (`libx264`) |

---

## Troubleshooting

<details>
<summary>YouTube says "Sign in to confirm you're not a bot"</summary>

- **Easiest:** Use **Upload video** next to the link box for local MP4 files.
- **Browser cookies:** Sign into YouTube in Chrome/Edge, then start with:
  ```powershell
  $env:SAFFRONCLIPPER_COOKIES_BROWSER='chrome'; ./run.ps1
  ```
- **Network:** Switch from mobile data/VPN to home Wi-Fi.

</details>

<details>
<summary>Run Tests (for developers)</summary>

```bash
python -m unittest discover -s tests -p "test_*.py"
```

</details>

---

## Support & License
Built by **Krish (Saffron Studio)**. If this tool saves you time:
- ⭐ **Star this repository** on GitHub
- ☕ [Buy Me a Coffee (International)](https://buymeacoffee.com/saffronstudio)
- ♥ [Razorpay (India UPI / Cards)](https://razorpay.me/@saffronclipper)

Licensed under the [MIT License](LICENSE).
