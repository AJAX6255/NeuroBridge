<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1TdFXPWv-c3F6tm7ui79PxS1cy_y39GQ2

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

----------------

Data Ingestion & Formatting
Audio Stream
PCM 16kHz (16-bit)
Client-side downsampling occurs via utils/audioUtils.ts before transmission.

Video Stream
JPEG Frames @ 1 FPS
Frames extracted from HTML5 Canvas, resized to 480x360, encoded as base64.

Processing Logic
Engine: Google Gemini 2.5 Flash
The application uses a Multimodal Large Language Model (LLM). Unlike statistical regression models (e.g., SVM, Random Forest) which rely on rigid feature extraction, this system uses in-context reasoning to analyze inputs.

Inference Chain
1. User video/audio received by model context window.
2. System Prompt defines "ND Interaction Schema" (EDI factors).
3. Model performs internal "Chain of Thought" reasoning.
4. Model executes report_interaction_state tool call.
5. JSON payload drives the React UI dashboard.
