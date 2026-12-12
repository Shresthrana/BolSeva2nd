# BolSeva usability study

Recruit 5–10 volunteers who are comfortable with at least one of Hindi, English, or Hinglish. Ask them to use their natural speaking style. Give each participant an anonymous ID and fictional task data. Use the same browser, microphone and quiet setting for all sessions where practical. Check the microphone and get consent before timing. Keep only anonymous scores and short notes about interaction failures.

## Tasks

Give participants only a task card. Avoid suggesting commands, example phrases, or field order. Allow up to three minutes per attempt. If they request help, note it and finish scoring the attempt as assisted.

| Task | Card A | Card B |
| --- | --- | --- |
| Create a driving licence demo application | Priya Demo, 25, 10 Lake Road Delhi, Delhi | Kiran Demo, 27, 20 Park Road Delhi, Delhi |
| Draft a theft complaint | Noor Demo, bicycle stolen, 7 March 2025, outside the market | Anil Demo, phone stolen, 8 March 2025, at the bus stand |

Each person attempts both tasks in both modes using different cards across modes. Alternate whether people start with voice or conventional entry. Alternate which card set and task they see first. Reset the chat and forms between attempts. Use [BolSeva chat](http://localhost:3000) for voice and the [conventional form page](http://localhost:3000/evaluation/form.html) for direct entry.

## Scoring

- Start timing when the participant sees the task card. Stop when the confirmation appears or three minutes elapse.
- Mark unassisted completion only if the correct request is confirmed with all four required fields correct. Record the number of correct fields separately.
- In voice mode, count retries and note whether a mistake first appeared in the browser transcript or after transcription. Keep recordings optional and obtain separate consent.
- Calculate completion rate per mode and compare paired completion times for participants who complete the same task in both modes. Report sample size, assisted attempts, timeouts, and common failure reasons.
- Keep any opted-in audio separate from scores. Use fictional content, record language preference and self-described accent only if shared voluntarily, and define a deletion date before recording.

| Participant ID | Language | Task/card | Mode | Unassisted completion | Correct fields / 4 | Seconds | Retries | Failure note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | |

## Automated transcript evaluation

Run **npm test -- test/voice-evaluation.test.js**. The corpus contains 100 unique synthetic voice transcripts and covers Hindi, English, Hinglish, transliterated terms, partial answers, unclear requests and invalid inputs.

- Intent accuracy counts the correct route, expected follow-up or refusal for each transcript.
- Field extraction accuracy counts the exact matches on fields annotated in the corpus.
- Task completion covers the 90 actionable scenarios and uses scripted follow-up replies to reach the task's intended result. The ten guardrail cases are scored under intent.

These scores describe the text workflow. Microphone and accent performance need consented recordings and real participant sessions.
