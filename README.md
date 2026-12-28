# Feedback Link

Insomnia template tag that requests a feedback link and inserts it into a request.

## Usage

1. In Insomnia, open **Preferences > Plugins** and install `@madashti23/insomnia-plugin-feedback-link`.
2. Add the **Feedback link** tag to a request where the link should appear.
3. Fill in the fields:
   - **API key** — issued under **Settings > Integrations > API keys** in your feedback account.
   - **Form ID** — the ID of a published form.
   - **Event type** — what happened, for example `request.sent`.
   - **Details** — optional plain text about the event.
   - **Customer reference** — optional reference for the customer.
4. Send the request. The tag returns the conversation link.

The tag makes one POST to the events endpoint and uses the returned `conversation.link`. The same fields produce the same idempotency key, so a retry returns the same link.

## Development

```bash
npm test
```

## License

MIT
