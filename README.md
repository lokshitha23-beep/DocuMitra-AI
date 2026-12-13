# DocuMitra AI

**Understand official documents. Know what to do next.**

DocuMitra AI is a hackathon prototype for Telugu- and English-speaking readers. It explains government notices and official circulars in accessible language, extracts important facts, creates a next-step checklist, flags terms for human review, and answers follow-up questions using the uploaded document as its evidence.

## Features
- Upload a text-based PDF or a photograph (PNG/JPG).
- Explain in Telugu, English, or both.
- Extract deadlines, amounts, requirements and consequences.
- Create a tickable action checklist.
- Flag unusual or potentially risky terms for human review.
- Ask follow-up questions with supporting quotations.
- Say "The document doesn't say" when the source does not contain an answer.
- Do not persist uploaded files in this prototype.

## Tech stack
- Frontend: HTML, CSS, JavaScript
- Backend: Python, Flask
- AI: Google Gemini API (`google-genai`)
- PDF text extraction: PyMuPDF
- Image OCR: Tesseract.js (runs in the browser)

## Run locally
1. Install Python 3.10 or newer.
2. Create and activate a virtual environment:
   ```bash
   python -m venv .venv
   # Windows PowerShell:
   .venv\Scripts\Activate.ps1
   ```
3. Install packages:
   ```bash
   pip install -r requirements.txt
   ```
4. Copy `.env.example` to `.env` and add your Gemini API key.
5. Start the server:
   ```bash
   python app.py
   ```
6. Open http://127.0.0.1:5000

## AI use
Gemini receives extracted document text and a task-specific prompt. The prompt requires document-only facts, exact supporting quotations, page labels where available, and an explicit "The document doesn't say" response for missing information. The application asks for structured JSON for the summary, key facts, checklist and risk warnings. Follow-up chat uses the same source text and grounding rules.

The AI can still misunderstand text or miss context. Users must verify important dates, amounts and obligations with the issuing authority. Risk warnings are review prompts, not legal conclusions.

## Privacy and safety
This prototype does not save uploaded documents to disk or a database. PDF text and OCR text are sent to the configured AI provider for processing. Do not upload real personal, financial, medical or otherwise sensitive documents in a public demo. The app is not legal, financial or medical advice.

## Current limitations
- Scanned PDFs are not OCR-processed yet; use a photo upload for OCR or a text-based PDF.
- OCR language availability depends on the Tesseract language data served by the CDN.
- Page references in extracted PDF text are page labels; image OCR currently has no page-level reference.
- This is a hackathon MVP, not a certified legal-document interpretation service.

## Deployment notes
For Render, create a Python web service, use `pip install -r requirements.txt` as the build command, and `gunicorn app:app` as the start command. Add `GEMINI_API_KEY` and `GEMINI_MODEL` as environment variables in the service dashboard. Never commit `.env` or expose your API key in frontend JavaScript.

## License
Add a license before public reuse if required by your project/team.
