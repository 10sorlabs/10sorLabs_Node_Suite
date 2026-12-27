# 10sorLabs MOSS Image Prompt Encoder

Start with the ComfyUI **MOSS-Image: Image Edit** template. Use its SFT model, Moss-Image-Edit LoRA, MOSS CLIP, VAE and sampler settings. This node replaces the two Text Encode MOSS-Image Edit nodes. Keep the existing model and guidance path.

| Input | Connection |
| --- | --- |
| clip | Load CLIP (moss_image) |
| vae | Load VAE (flux2-vae_small) |
| prompt | Dataset Review → prompt, or Prompt List → prompt |
| image_1 | Reference Loader → image1 (face) |
| image_2 | Reference Loader → image2 (body) |
| image_3, image_4 | Optional additional references in order |

Use a single still per socket. Both face and body instructions come from your prompts. The node translates literal <image1> through <image4> tags to Picture 1 through Picture 4. Resolve any MODEL_DNA placeholders before connecting the list.

Connect positive and negative to the KSampler. Keep Empty Flux2 Latent Image at batch size 1 with the desired output dimensions. Connect VAE Decode → Dataset Save images and Dataset Review plan → Dataset Save plan. Optionally connect timing → Preview Any.

The resolution slider limits pixels per reference to approximately resolution squared, rounding sides down to multiples of 16. Zero retains source scale with the same alignment. It does not set the output resolution.

Each execution encodes the negative once, each positive separately and each distinct RGB reference view once through the VAE. Timing covers conditioning only. The sampler still runs per prompt. For two distinct references and 24 prompts look for "24 prompts · 2 refs · 2 VAE encodes". No persistent tensor cache is used.

Requires a ComfyUI build with TextEncodeMOSSImageEdit. No extra Python dependencies. Run the lightweight routing tests with `python3 tests/test_moss_batch.py`.
