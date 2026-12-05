# Contributing

Issues and pull requests are welcome, especially:

- support for more JT/T 808/1078 message types (playback control, alarms with attachments, JT/T 1078-2016 vs 2019 differences);
- packet captures (with IMEI/phone numbers anonymized) from devices that behave differently;
- tests: every protocol change should come with a test in `test/`.

Run `npm install && npm test` before opening a PR. Never commit real device identifiers, server IPs or credentials.
