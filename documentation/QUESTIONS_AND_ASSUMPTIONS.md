# Questions & Assumptions for City Council

## Key Questions for Stakeholders
1. **Accepted Document Formats:** Are TIFF or multi-page scanned PDFs common, in addition to PDF, JPG, and PNG?
2. **Languages:** Are all supplier invoices in English, or are multilingual invoices received?
3. **Currency:** Does the council process foreign-currency invoices, and if so, should exchange rates be recorded?
4. **Mandatory Invoice Fields:** Is a Purchase Order (PO) number strictly mandatory for all invoices above a certain threshold?
5. **Tax Rules:** How should tax-inclusive vs. tax-exclusive invoices and tax-exempt suppliers be handled?
6. **Duplicate Definition:** If a supplier re-submits a corrected invoice with the same invoice number, should it be rejected or linked as a revision?
7. **Payment System Integration:** Which ERP/payment system (e.g., SAP, Oracle, Civica) will eventually consume approved invoices?
8. **Approval Permissions:** Should approval limits be tiered by invoice amount (e.g., Clerk vs. Senior Manager)?
9. **Data Retention:** How many years must original invoice documents and audit logs be retained?
10. **AI Provider Restrictions:** Are there data-residency or GDPR/public-sector restrictions on sending invoices to external LLM APIs?

## Sensible MVP Assumptions
- **Formats:** PDF, JPG, JPEG, and PNG up to 10MB are supported.
- **Language:** English (`eng`) is assumed for OCR and AI extraction.
- **Currency:** Original currency is preserved without automatic FX conversion.
- **Tax Handling:** Tax-exclusive is the default calculation; tax-inclusive invoices are flagged with `TAX_INCLUSIVE_AMBIGUITY` for human review.
- **Approval:** Clerks upload, edit, and submit invoices; Admins approve, reject, and resolve confirmed duplicates.
- **AI Safety:** When `OPENAI_API_KEY` is not configured in development, a deterministic `DEV_FIXTURE` parser is used and clearly labelled.

