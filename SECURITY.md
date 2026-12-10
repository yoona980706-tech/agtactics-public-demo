# Public demo security notes

- Do not enter personal, team-confidential, or real match data.
- This static site stores data in the visitor's browser profile. It has no authentication, server-side tenant isolation, or operator identity verification.
- Use a separate browser profile for separate testers. A shared profile shares its localStorage.
- The browser network policy disables outbound connections (`connect-src 'none'`). No external fonts, analytics, AI APIs, or image hosts are required.
- A visitor may modify browser storage or client-side code. The local “approval” status is not authoritative.
- Security reports should describe the issue and affected file only; do not include live credentials or personal player data.
