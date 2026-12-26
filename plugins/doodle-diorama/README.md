# Doodle Diorama

Tell Claude a story, get a finished vertical short: flat hand-drawn doodle people act inside lit 3D places, with an AI narrator from ElevenLabs, word captions, a flying camera, its own music and sounds. Everything in the picture is drawn by code on your own computer.

Install, in any terminal:

```
claude plugin marketplace add mustafamzory8/doodle-diorama
claude plugin install doodle-diorama@doodle-diorama
```

Start a new session, then: `/doodle-diorama:clip the man who sold the Eiffel Tower`, or just say what the clip should be about. The first time, Claude downloads everything that is needed by itself (Python packages, ffmpeg, a speech model, a hidden browser; about 400 MB). The narrator is made on your own ElevenLabs account: sign in once with `/mcp`.

Nothing is collected or posted; your conversation goes to Claude and the narrator's text to your ElevenLabs account. Full description, pictures, privacy and help: https://github.com/mustafamzory8/doodle-diorama
