# Phase 1: reference engine audit

The specified Hugging Face Space has one published application deployment in its [visible history](https://huggingface.co/api/spaces/shreyask/ace-step-webgpu/commits/main): `24b978898176d931a885fcebf6db11ad8aeffacf`. The other commit is the initial repository commit. No separate smaller runnable Space revision was identified there.

The deployment's [worker source](https://huggingface.co/spaces/shreyask/ace-step-webgpu/blob/24b978898176d931a885fcebf6db11ad8aeffacf/_source/src/worker.js) pins ONNX revision `bdabfb5684fd70fcc76f98cbb51bb9ebc47ee342`. Its model-loading function selects these files, whose sizes are listed in the [pinned model manifest](https://huggingface.co/api/models/shreyask/ACE-Step-v1.5-ONNX/tree/bdabfb5684fd70fcc76f98cbb51bb9ebc47ee342/onnx):

| Required weight file | Bytes |
| --- | ---: |
| `condition_encoder.onnx.data` | 2,433,449,984 |
| `dit_decoder_fp16_v2.onnx.data` | 3,150,905,344 |
| **Subtotal (lower bound)** | **5,584,355,328** |

This excludes the text encoder, embeddings, LM, detokenizer, VAE, tokenizers, graphs and runtime. The published deployment is not a ~2 GB download. Shortening output does not change the model files requested at startup. Quantized files exist in the model repository, but swapping them in is not equivalent to finding the documented smaller build: the worker explicitly notes garbled output with the quantized condition encoder.

No weights were downloaded and no generation was attempted on the ASUS. These are published file sizes, not measured network traffic, RAM, or inference time. Integrated graphics alone do not establish success or failure.

## Test status

The Phase 1 prototype stages the exact published worker and preserves its execution and caching. Follow the root README to run it on the ASUS. The upstream per-file progress does not cover every download (some external weights are passed by URL to ONNX Runtime), and the cache behavior has not been validated. Do not interpret load completion as generation success. A genuinely smaller deployment, if one becomes available, needs its own separate test.
