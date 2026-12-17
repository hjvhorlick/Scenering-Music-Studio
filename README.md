# Scenering Music Studio

Create full AI songs with vocals, lyrics, and instrumentals for **free** without overloading an entry-level PC.

## Option A — Always-On Cloud Mode (Permanent, Zero Notebooks)

Connects directly to the live **ACE-Step 1.5** Space (`ACE-Music/Ace-Step-v1.5`) on Hugging Face ZeroGPU—always online 24/7 with no temporary Colab sessions to restart.

1. Create a free Hugging Face account and generate a **Read** access token at [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens).
2. Add `HF_TOKEN=<your_token>` to your server secrets (`.env` / AI Studio **Settings → Secrets**) for free daily ZeroGPU compute.
3. Optional: add `GEMINI_API_KEY=<your_key>` to enable the built-in AI Songwriter assistant.

## Option B — Free Session GPU (Google Colab / Kaggle T4)

For unlimited marathon sessions without daily ZeroGPU caps:

1. Open **Cloud GPU Setup** in the app and click **Download Colab Notebook** (`colab/ace-step-server.ipynb`).
2. Upload it to [Google Colab](https://colab.research.google.com/), switch **Runtime → Change runtime type → T4 GPU**, and run **Step 1** and **Step 2**.
3. Copy the `https://....trycloudflare.com` URL printed by Step 2 into **Cloud GPU Setup** and click **Test & Connect**.

---

## Local Browser Feasibility Diagnostic (`feasibility/`)

The original local browser WebGPU/ONNX feasibility harness remains intact under `feasibility/`. See [engine findings](feasibility/ENGINE-FINDINGS.md) for the hardware & memory measurements on entry-level laptops.
