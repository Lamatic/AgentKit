# ToR Fit Scorer — Next.js app

The UI for the `tor-fit-scorer` Lamatic flow. Paste a ToR and a CV, then click **Score my fit**. The app shows the verdict, the mandatory-requirement checks, each scored criterion with verified evidence, and the draft EOI, which you can copy or download.

```bash
cp .env.example .env.local   # TOR_FIT_SCORER, LAMATIC_API_URL, LAMATIC_PROJECT_ID, LAMATIC_API_KEY
npm install
npm run dev
```

- `actions/orchestrate.ts` is a server action. It validates input length, calls the flow through the Lamatic SDK and validates the response with zod.
- `lib/lamatic-client.ts` creates the Lamatic client and resolves the flow ID from the `envKey` in `../lamatic.config.ts`.
- `lib/schema.ts` defines the report schema that the UI relies on.
- `components/` holds the input workbench and the report view.

Click **Load sample** to fill both fields with fictional data for a quick demo.
