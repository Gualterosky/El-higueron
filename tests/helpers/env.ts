// Import this first. A fake address: if a test tried to use the real database,
// it would fail instead of reading or changing it.
process.env.DATABASE_URL = "postgresql://test:test@ep-test.invalid/test"
process.env.BETTER_AUTH_SECRET = "secreto-solo-para-pruebas-0123456789"
delete process.env.RESEND_API_KEY
