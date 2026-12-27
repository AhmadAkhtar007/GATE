<img src="docs/images/hero.webp" width="100%" alt="GATE on a tilted screen, with a heatmap, a rate limit and a list of callers. Headline: See who's using your API keys.">

# GATE

**Governance of API Tokens and Endpoints**

GATE is a dashboard for API keys. Pick a key to see who is calling, how fast the answers come back, and the minute something went wrong.

No framework, no libraries, no build step. Clone it and open `index.html`.

> This is a working front-end demo. Every key, caller and request is made up, and nothing is connected to a real API.

[See it move](#see-it-move) · [What it does](#what-it-does) · [Run it](#run-it) · [How it's built](#how-its-built) · [What's next](#whats-next)

## See it move

<img src="docs/images/demo.webp" width="100%" alt="Screen recording: reading a spike on the heatmap, switching between keys, opening a failed request, checking the month's usage and rotating a key.">

## What it does

### Find the minute it went wrong

Each column is one minute and each row is a range of response times. The brighter the square, the more requests it holds.

<img src="docs/images/spike.webp" width="100%" alt="Heatmap of response times. A deploy at 1:57 PM is followed by slow requests, and then by requests turned away at the rate limit.">

In the sample data, a deploy goes out at 1:57 PM. Requests slow down, and by 2:00 PM the key hits its rate limit. The bottom row counts the calls that were turned away with a 429, the code for "too many requests".

### Follow it to one request

Open the logs, filter to the failures, and read what happened. If a key has leaked, rotate it.

<img src="docs/images/trace.webp" width="100%" alt="A failed request opened to show its details, beside the window that rotates a key.">

### Everything around the key

Set what each key may do, check which webhooks are failing, compare 30 days of traffic, and copy a code sample with the right key name in it.

<img src="docs/images/more.webp" width="100%" alt="The usage chart, the webhooks list and the docs page.">

### Works on a phone

<img src="docs/images/phone.webp" width="100%" alt="Three phones showing the key list with the heatmap, the logs and the usage chart.">

### Small things that matter

- Press <kbd>/</kbd> to find a key.
- The heatmap can be read square by square with the arrow keys.
- On a wide screen, choose between the tilted view and a flat one.
- In the tilted view, the far side is out of focus until you point at it.

## Run it

```bash
git clone https://github.com/AhmadAkhtar007/GATE.git
cd GATE
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static file server works, and so does opening `index.html` directly.

## How it's built

The app is plain HTML, CSS and JavaScript.

- **The tilt:** one 3D matrix places the whole page in perspective. It's still a live page, so buttons, text fields and tooltips work at an angle.
- **The green light:** a small WebGL shader draws it behind the main panel. Without WebGL, a plain gradient takes its place.
- **The heatmap:** 360 page elements, each coloured by how many requests it holds.

```text
index.html     the page
src/app.js     views, heatmap, logs, dialogs and the tilted view
src/data.js    sample data: keys, callers, webhooks
src/style.css  tilted, flat and phone layouts
fonts/         Geist and Geist Mono
docs/images/   pictures in this README
```

To try your own keys, start with `src/data.js`. Each one has a name, a type, its traffic, its limit and its callers.

## What's next

- [ ] Read keys and traffic from a real API
- [ ] Choose the time range on the heatmap
- [ ] Set an alert for errors or slow requests
- [ ] Give a key an expiry date
- [ ] Save changes between visits

## Credits

- **Design:** based closely on an existing API dashboard design. The code, logo, icons, avatar and moving light here were made for this project.
- **Fonts:** Geist and Geist Mono, both under the SIL Open Font License 1.1. See [`fonts/LICENSE.txt`](fonts/LICENSE.txt).
