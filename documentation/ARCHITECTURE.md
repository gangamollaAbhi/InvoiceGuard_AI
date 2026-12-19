# InvoiceGuard AI Architecture

## Modular Monolith Design
InvoiceGuard AI uses a modular monolithic architecture with a React + Vite SPA (`client/`) and an Express.js + Mongoose REST API (`server/`).

### Backend Layers
- **Routes (`server/src/routes/`):** Define endpoints, attach authentication (`protect`), role-based authorization (`authorize`), rate limiting, and Zod body validation (`validateBody`).
- **Controllers (`server/src/controllers/`):** Thin HTTP handlers that delegate business logic to services and return standardized JSON responses.
- **Services (`server/src/services/`):**
  - `ocrService.js`: Extracts embedded text from PDFs (`pdf-parse`) and runs OCR (`tesseract.js`) on images.
  - `aiExtractionService.js`: Calls OpenAI with structured JSON output and validates against `aiExtractionResponseSchema`.
  - `duplicateService.js`: Runs 3-level duplicate detection (SHA-256, normalized vendor+invoice#, and vendor+date+currency+total).
  - `validationService.js`: Performs decimal-safe integer-cents financial checks, date checks, required field checks, and assigns `READY_FOR_REVIEW`, `NEEDS_ATTENTION`, or `BLOCKED`.
  - `invoiceService.js`: Orchestrates upload, extraction, manual edits, revalidation, and approval workflow.
  - `auditService.js`: Writes immutable `AuditLog` entries.
- **Models (`server/src/models/`):** `User`, `Invoice`, `AuditLog` with appropriate indexes.

