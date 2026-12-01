# Chat delivery and application credits

Each submitted question has a UUID that survives credit confirmation and retries.
The server scopes its ledger to the authenticated member and fingerprints the
entire original payload except the UUID and credit consent. Reusing an ID with
changed input returns a conflict.

An atomic Redis claim permits only its first delivery to reserve credits and
invoke the model. Concurrent deliveries return processing status. The credit
reservation also uses the request ID. Completed and failed responses are saved
atomically with the terminal ledger state. Failed responses refund their credit
ticket before being marked failed; verified-data outage summaries retain their
existing refund behavior.

Answers remain recoverable for seven days. A small permanent marker prevents
another analysis after that cache expires. Processing claims never expire or
allow takeover: a worker interruption or an uncertain storage acknowledgement
returns an unresolved state and cannot start another inference. Resolving such
an interrupted request or refunding its original debit requires reconciliation;
status checks do not guess that inference failed.

`GET /.netlify/functions/chat-request?id=<uuid>&language=he` authenticates the
member and reads status only, without entitlement checks, credit changes or AI
calls. A 404 does not prove a delayed POST will never arrive, so explicit resend
retains the same ID. The browser keeps pending IDs and question text in session
storage, without saving chart snapshots, images or conversation history there.

Run the offline suite with `node --test tests/*.test.mjs`. The request integration
scenarios can also use a dedicated, disposable local Redis via
`ASAF_TEST_REDIS_SOCKET`; that test mode clears its database between scenarios.
