# 10sorLabs · Reference Loader

A mixed-media input node for ComfyUI. Drop files onto one panel and connect each reference separately. The empty node has no output sockets.

**0.1.0 beta** · Classic ComfyUI canvas with JavaScript enabled. No additional Python packages required for normal use.

## Install

Clone this repository into ComfyUI/custom_nodes or extract it there. The expected path is `ComfyUI/custom_nodes/ComfyUI-10sorLabs/__init__.py`. Restart the ComfyUI server, refresh the browser and search for **10sorLabs Reference Loader**.

## Use

Drop a group of files or choose **browse**. Sockets follow the order received by the browser. Each media type has its own counter.

| File | Socket | Connect to |
| --- | --- | --- |
| body.png | image1 · IMAGE | Set_body_reference or Preview Image |
| face.jpg | image2 · IMAGE | Set_face_reference or Preview Image |
| motion.mp4 | video1 · VIDEO | Get Video Components |
| voice.wav | audio1 · AUDIO | Preview Audio |

Use ↻ to replace a file with another of the same type while keeping its connections. Use × to remove a reference. Later labels of that type are renumbered. Removing a reference leaves the file on the server.

- Images support PNG, JPEG, WebP, BMP and TIFF. No mask output.
- Videos support MP4, MOV, WebM, MKV and M4V. Use Get Video Components to extract frames and sound.
- Audio supports WAV, FLAC, MP3, OGG, M4A, AAC and Opus.
- Codec support depends on ComfyUI and the browser. A missing preview can also mean the file is absent.
- Up to 32 files per node. All references on an executed node are loaded together. Large images and long audio clips can use substantial RAM.
- The server reserves 32 union outputs. The extension shows only populated, typed sockets. External API tools may show the full server schema. API input `references` is a JSON string containing an ordered array such as `[{"kind":"image","name":"body.png"}]`.

## Storage

Files are uploaded to the connected ComfyUI server under `input/10sorLabs/`. Workflows store filenames, not media. Copy those files separately when moving between machines. Do not commit private inputs. If uploads fail, check server and reverse proxy size limits.

## Verification

Run `python tests/test_loader.py` from the repository root for manifest, cache and ordering checks. For the optional browser smoke test, install Playwright in a separate test environment, run `python -m playwright install chromium`, then `python tests/browser_smoke.py`. Set CHROMIUM_PATH to use a local Chromium executable. These tests stub ComfyUI.

Before distributing to customers, test in ComfyUI with the four files above. Connect both images to separate previews, video to Get Video Components and a frame preview, and audio to Preview Audio. Queue, save, reopen and queue again. Replace the first file, then remove it and verify that the second image still goes to its own preview. Check duplicate filenames and missing media on your target deployment.
