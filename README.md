<p align="center"><img src="media/cover.jpg" alt="Doodle Diorama: flat doodle people in lit 3D places" width="100%"></p>

<h1 align="center">Doodle Diorama</h1>
<p align="center"><b>Tell Claude a story. Get a finished vertical short.</b><br>
Flat, hand-drawn doodle people act inside deep, warmly lit 3D places. One fast narrator, captions on every word, a flying camera, its own music and sounds.</p>

<p align="center"><img src="media/comet.webp" alt="The Pills Against the Comet, 12 seconds" width="270">&nbsp;&nbsp;&nbsp;<img src="media/coat.webp" alt="The Coat That Arrested a Mayor" width="270"></p>
<p align="center">With sound: <a href="https://github.com/mustafamzory8/doodle-diorama/releases/latest/download/comet-pills.mp4">The Pills Against the Comet</a> (12 s) &nbsp;·&nbsp; <a href="https://github.com/mustafamzory8/doodle-diorama/releases/latest/download/the-coat.mp4">The Coat That Arrested a Mayor</a> (19 s)</p>
<p align="center"><a href="https://github.com/mustafamzory8/doodle-diorama/actions/workflows/test.yml"><img src="https://github.com/mustafamzory8/doodle-diorama/actions/workflows/test.yml/badge.svg" alt="works on Windows, Mac and Linux"></a></p>

Doodle Diorama is a plugin for [Claude Code](https://code.claude.com). Everything in the picture is drawn by code on your own computer: no AI video, no stock footage, no editing program. The script is checked against sources, the narrator is a natural AI voice from ElevenLabs, and the clip is as long as the story needs, not a second longer.

## Install

You need [Claude Code](https://code.claude.com/docs/en/setup) and [Git](https://git-scm.com) on your computer. In any terminal:

```
claude plugin marketplace add mustafamzory8/doodle-diorama
claude plugin install doodle-diorama@doodle-diorama
```

Then start a new session. The plugin is there in the terminal, in the Code tab of the desktop app and in VS Code. Inside a terminal session one line is enough: `/plugin install doodle-diorama --marketplace mustafamzory8/doodle-diorama`

Only the desktop app and no `claude` command? Open [Customize, Plugins](https://claude.ai/customize/plugins), choose Add, Add marketplace, and enter `https://github.com/mustafamzory8/doodle-diorama`. Or without GitHub: download [doodle-diorama.zip](https://github.com/mustafamzory8/doodle-diorama/releases/latest/download/doodle-diorama.zip) and choose Add, Upload plugin.

For the voice, sign in to ElevenLabs once: type `/mcp` and choose `elevenlabs`, or in a terminal:

```
claude mcp login plugin:doodle-diorama:elevenlabs
```

(You already use the ElevenLabs plugin or connector? Then there is nothing to do.)

## Your first clip

```
/doodle-diorama:clip the man who sold the Eiffel Tower
```

or just say it: *"Make a Doodle Diorama clip about the man who sold the Eiffel Tower."*

The first time, Claude sets up everything that is needed by itself (one command, about 400 MB, about ten minutes) and draws a proof picture to make sure that your computer draws exactly what ours does. Then it writes the script with you, makes the voice after your yes, builds the places, lets the people act, checks every picture and gives you the mp4.

## What you need

| | |
|---|---|
| **Claude Code** on your own computer | terminal, the Code tab of the desktop app, or VS Code. Windows 10 and 11, macOS 14 or newer, Linux (Ubuntu 22.04, Debian 12 or newer). Made on Windows 10; every version is tested here automatically on Windows, on a Mac with an Apple chip and on Linux |
| **Python 3.10 to 3.14**, 64 bit | everything else (ffmpeg, speech model, fonts, materials) is downloaded by the plugin into a folder of its own, `.cache/doodle-diorama` in your home; only the hidden browser goes where Playwright keeps it |
| **ElevenLabs account** | for the narrator Jarnathan from their voice library. Any paid plan, Starter is enough; also needed if you want to earn money with the clips. A 20 second clip costs about 500 credits, a minute about 1,500 (two takes, the better one is used). Claude tells you the price before |
| **Space and memory** | 2 GB free on the disk, 4 GB of memory, better 8 |
| **Graphics** | any chip from the last ten years; it was made on a small laptop with Intel HD 520. Without one it draws the same pictures, but a hundred times slower: enough for a test, not for a whole clip |

## What is inside

<p align="center"><img src="plugins/doodle-diorama/skills/clip/docs/look/places.jpg" alt="Some of the ready places" width="100%"></p>
<p align="center"><img src="media/people.jpg" alt="Some of the 70 people" width="80%"></p>

- **Renderer** of its own (WebGL2): normal and roughness maps, soft shadows, ambient occlusion, light shafts, glowing bloom, motion blur, depth of field, ACES tone mapping, ink lines
- **70 people** with 39 faces, 50 arm poses, 70 hats and hair styles, 50 costumes and 97 things for the hand, all of them acting on the spoken words
- **250 things and nine ready places**: throne hall, office, shop, sunset hill, village at night, country road, ship in a storm, a ground cut open, the inside of a head
- **Ten special pictures**: cut open, glowing line, desk from above, ghost, wish, x-ray, and more
- **Narrator** Jarnathan with **automatic emotion tags**, the better of two takes, pace and pauses set by themselves
- **Sound** made from numbers: 140 effects, seven moods of music, mixed to -14 LUFS
- **A strict check** that measures what a tired eye forgets: a face that is smeared or hidden behind a hand, a lamp or a table, writing that nobody can read or that lies under the captions, somebody who jumps during a flight, a last view that does not rest, and what goes wrong when the voice speaks slower. Claude repairs it before you see the clip
- **The craft**, written down: how such stories are built, how long they may be, which picture tells what, 41 checked ideas with sources
- **Two complete clips** with all their files, to learn from and to test with

## Time

| Clip | Pictures | Drawing time on our small laptop from 2016 |
|---|---|---|
| 12 s | 370 | 6 minutes |
| 19 s | 570 | 11 minutes |
| 60 s | 1800 | about 35 minutes |

A newer computer is much faster: on a Mac with an Apple chip the automatic test measured 0.1 s for a picture, so a whole minute of film takes about five minutes. The set-up measures yours and tells you. Before the drawing, Claude needs an hour or more for script, places, acting and repairs, for a whole minute of film two to three hours. That is a lot of work: on a small plan it can reach the usage limit. Claude keeps a progress file, so say *"go on"* after the pause.

**For the same quality** choose the strongest model you have (`/model`): the examples were made with Claude Opus. A small model makes simpler clips.

## Update and remove

```
claude plugin update doodle-diorama@doodle-diorama
claude plugin uninstall doodle-diorama@doodle-diorama
```

Before you remove it, tell Claude *"remove the Doodle Diorama set-up"*: it deletes the Python packages, the speech model and the materials. The hidden browser (about 430 MB) stays unless you ask for it too, because other programs may use it.

## If something does not work

| | |
|---|---|
| `git` not found while installing | install [Git](https://git-scm.com), then try again |
| "Cannot access repository" or "Repository not found or not accessible" | This project is public: nobody has to be invited, and it does not need the Claude GitHub App. Check the spelling, `mustafamzory8/doodle-diorama`. The *Organization settings* of a Team or Enterprise plan accept only private and internal repositories: add it on your own [plugins page](https://claude.ai/customize/plugins) instead, use the two commands above, or upload [doodle-diorama.zip](https://github.com/mustafamzory8/doodle-diorama/releases/latest/download/doodle-diorama.zip) |
| No Python | Windows: `winget install -e --id Python.Python.3.12`. Mac: `brew install python@3.12`. Linux: your package manager, with `python3-venv` |
| Linux: the hidden browser does not start | once: `sudo ~/.cache/doodle-diorama/python/bin/python -m playwright install-deps chromium`, then the set-up again |
| ElevenLabs says 402 | the voice library needs a paid plan |
| Everything is very slow | ask Claude to run the step `pc`: it says whether the graphics chip is used and how much memory is free |
| Wrong letters or colours | ask Claude to run `proof.py`: it compares your picture with ours |

It does not work in the chat of claude.ai or in cloud sessions, because the pictures are drawn on your computer.

## Privacy

The plugin collects nothing and has no server of its own. The films are drawn on your computer and nothing is posted. What leaves it:

- **Claude Code** sends your conversation to Anthropic, as always: the story, the script, the code and the test pictures that Claude looks at ([how Claude Code handles data](https://code.claude.com/docs/en/data-usage)). Claude also searches the web for sources.
- **ElevenLabs** gets the text for the narrator, on your own account ([privacy policy](https://elevenlabs.io/privacy-policy)); the finished voice comes back from elevenlabsusercontent.com. The sign-in also covers other functions of ElevenLabs, which this plugin never uses. If `ELEVENLABS_API_KEY` is set on your computer, that key is used instead of the sign-in.
- **The set-up** downloads programs from pypi.org, cdn.playwright.dev and alphacephei.com.

## Good to know

- The narrator is an AI voice. Say so if somebody asks, and look up what your platform wants to be labelled.
- The stories are true or are told as legends, with their sources. Please keep it that way.
- The look is inspired by the doodle-in-3D shorts of the YouTube channel Ricks Clips. The numbers in the documents (length, shots, colours, public view counts) were measured on its 36 public shorts from October to December 2026. This project is not connected with the channel and contains none of its pictures, sounds, texts or characters.

[MIT licence](LICENSE) for everything except the two voice files of the examples. Third-party fonts, programs and voices: [THIRD-PARTY.md](THIRD-PARTY.md).

---

<div dir="rtl">

## بالعربي

**Doodle Diorama** إضافة لـ Claude Code: تعطيه قصة، ويعطيك فيديو عمودي جاهز. شخصيات مرسومة مسطحة تمثّل داخل أماكن ثلاثية الأبعاد، مع صوت معلّق طبيعي بالذكاء الاصطناعي (ElevenLabs) وكلمات على الشاشة وموسيقى وأصوات.

1. **التنصيب:** انسخ السطرين الموجودين فوق في قسم Install إلى الـ terminal، ثم ابدأ جلسة جديدة في Claude Code. إذا قال لك إن المستودع غير متاح: نزّل [doodle-diorama.zip](https://github.com/mustafamzory8/doodle-diorama/releases/latest/download/doodle-diorama.zip) وارفعه من [صفحة الإضافات](https://claude.ai/customize/plugins): Add ثم Upload plugin.
2. **الصوت:** سجّل دخولك في ElevenLabs مرة واحدة: اكتب `/mcp` واختر `elevenlabs`. صوت Jarnathan يحتاج اشتراكًا مدفوعًا في ElevenLabs، وأصغر اشتراك يكفي.
3. **أول مقطع:** اكتب: «سوي مقطع Doodle Diorama عن …». في أول مرة ينزّل Claude كل المتطلبات بنفسه (حوالي 400 ميغا وعشر دقائق).

طول الفيديو تقرره القصة. والكتابة معك بالعربي، أما صوت المقطع وكلماته فبالإنجليزي.

**حتى تطلع نفس الجودة:** اختر أقوى موديل عندك من الأمر `/model`. المثالان انعملوا بـ Claude Opus، والموديل الصغير يعطي مقطعًا أبسط.

</div>
