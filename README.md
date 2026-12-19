# InvoiceGuard AI – AI-Powered Invoice Processing & Verification System

## Overview
InvoiceGuard AI is a full-stack MERN web application built for a city council accounts department to automate supplier invoice data extraction, independently validate financial calculations, detect duplicate submissions, and enforce a human-in-the-loop review and approval workflow.

**Core Principle:** AI assists with structured data extraction only. AI never approves invoices or initiates payments. A human clerk/administrator must make the final decision.

## Features
- **Authentication & RBAC:** JWT authentication with `bcrypt` password hashing and `ADMIN` / `CLERK` roles.
- **Secure Invoice Upload:** Drag-and-drop upload for PDF, JPG, JPEG, and PNG with MIME, extension, magic-byte content validation, size limits, and SHA-256 hashing.
- **AI & OCR Extraction:** Embedded PDF text extraction (`pdf-parse`), OCR fallback (`tesseract.js`), and configurable OpenAI structured JSON extraction validated with Zod (plus a clearly labelled development-only fixture fallback when `OPENAI_API_KEY` is unset).
- **Independent Validation Engine:** Decimal-safe integer-cents financial checks (line items, subtotal, tax, shipping, grand total), date checks, required field checks, and confidence indicators (`High`, `Medium`, `Low`, `Unavailable`).
- **3-Level Duplicate Detection:**
  1. Exact file duplicate (SHA-256 hash)
  2. Normalized vendor name + normalized invoice number
  3. Possible duplicate (vendor + invoice date + currency + grand total)
- **Two-Column Review Screen:** Side-by-side document preview (zoom & download) and editable extracted fields with instant revalidation.
- **Human Approval Workflow & Immutable Audit Trail:** `PENDING_REVIEW` → `PENDING_APPROVAL` → `APPROVED` / `REJECTED`, with blocked-invoice protection and full audit logging.

## Technology Stack
- **Frontend:** React 18, Vite, Tailwind CSS, React Router DOM, Axios, Recharts, Lucide React, React Hot Toast
- **Backend:** Node.js, Express.js, MongoDB, Mongoose, JWT, bcryptjs, Multer, Zod, pdf-parse, tesseract.js, OpenAI SDK
- **Testing:** Jest, Supertest, MongoDB Memory Server

## Folder Structure
```text
InvoiceGuard_AI/
├── client/                 # React + Vite frontend
├── server/                 # Express + Mongoose backend
│   ├── src/
│   │   ├── config/
│   │   ├── constants/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   └── validators/
│   ├── scripts/            # Synthetic invoice generator
│   └── tests/              # Jest + Supertest suite
├── documentation/          # Architecture, Assumptions, Verification Log
└── sample-invoices/        # 7 synthetic test invoices
```

## Setup & Installation

### Prerequisites
- Node.js 18+
- MongoDB (local or MongoDB Atlas)
- OpenAI API key (optional in development; dev fixture fallback is available)

### 1. Backend Setup
```bash
cd server
cp .env.example .env
# Edit .env with your MONGODB_URI, JWT_SECRET, and OPENAI_API_KEY
npm install
npm run dev
```

### 2. Frontend Setup
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

### 3. Generate Synthetic Invoices & Run Tests
```bash
node server/scripts/generateSampleInvoices.js
cd server
npm test
```

## API Endpoints
- `GET /api/health` – Health check
- `POST /api/v1/auth/register` – Register user
- `POST /api/v1/auth/login` – Login
- `GET /api/v1/auth/me` – Current user
- `GET /api/v1/auth/users` – List users (Admin)
- `POST /api/v1/invoices/upload` – Upload & process invoice
- `GET /api/v1/invoices` – List invoices with search, filters, pagination
- `GET /api/v1/invoices/:id` – Get invoice details
- `PATCH /api/v1/invoices/:id` – Edit fields & revalidate
- `POST /api/v1/invoices/:id/extract` – Retry AI extraction
- `POST /api/v1/invoices/:id/revalidate` – Re-run validation
- `GET /api/v1/invoices/:id/preview` – Authenticated document preview
- `POST /api/v1/invoices/:id/submit-review` – Submit for approval
- `POST /api/v1/invoices/:id/approve` – Approve invoice (Admin)
- `POST /api/v1/invoices/:id/reject` – Reject invoice with reason (Admin)
- `POST /api/v1/invoices/:id/resolve-duplicate` – Resolve duplicate (Admin)
- `GET /api/v1/invoices/:id/audit` – Invoice audit trail
- `GET /api/v1/dashboard/stats` – Dashboard statistics & charts

## Deployment
- **Frontend:** Deploy `client/` to Vercel (`npm run build`, output `dist/`, set `VITE_API_BASE_URL`).
- **Backend:** Deploy `server/` to Render (`npm start`, set `MONGODB_URI`, `JWT_SECRET`, `OPENAI_API_KEY`, `CLIENT_URL`).
- **Database:** MongoDB Atlas.
- **Storage:** Configure private persistent disk or S3-compatible object storage for `UPLOAD_DIR`.

