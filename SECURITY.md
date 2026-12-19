# Security

Please report vulnerabilities privately through GitHub's **Report a vulnerability** button on this repository (Security → Advisories), not in a public issue.

Design rules the code holds to, so reports against them are especially welcome:
- The server decides identity, role, position, proximity group and room capacity; it never trusts the client for them.
- Session and email-link tokens are random 256-bit values stored only as SHA-256 hashes; passwords use Argon2id.
- The development identity and the development mail sink refuse to run in production.
- Secrets live only in server environment variables; `.env.example` holds synthetic values.
