# Builds the single-file Claude artifact from the app's www/ code: python3 claude/build.py
import re,pathlib,base64
R=pathlib.Path(__file__).resolve().parent.parent
html=(R/'www/index.html').read_text();css=(R/'www/styles.css').read_text();app=(R/'www/app.js').read_text();ext=(R/'claude/ext.js').read_text();art=(R/'www/art.js').read_text();planner=(R/'www/planner.js').read_text();words=(R/'www/english-words.js').read_text();english=(R/'www/english.js').read_text()
css=re.sub(r'@font-face\{[^}]*\}\n?','',css)
css+='''
/* Claude web version extras */
.sdot{width:10px;height:10px;border-radius:50%;flex:none;margin:0 4px;background:#f0a91c;box-shadow:0 0 0 4px color-mix(in srgb,#f0a91c 22%,transparent);transition:background .3s,box-shadow .3s}
.sdot.ok{background:#16a364;box-shadow:0 0 0 4px color-mix(in srgb,#16a364 22%,transparent)}.sdot.loc{background:#d42a5b;box-shadow:0 0 0 4px color-mix(in srgb,#d42a5b 22%,transparent)}
.sdot.busy{animation:sp 1.2s ease-in-out infinite}@keyframes sp{50%{opacity:.4}}
.gst{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:12px 0 0;font-size:12.5px;color:var(--mute)}.gst .gdot{width:7px;height:7px;margin:0 2px 0 0;background:#16a364}
.gdot{width:10px;height:10px;border-radius:50%;background:var(--c4);flex:none;margin:0 9px}
'''
head='''<meta name="claude:search" content="A personal life planner with an illustrated landscape that follows the time of day and a 24-hour dial. Plan the day on a draggable timeline, tick tasks and habits, and keep goals on a mountain, trips on postcards, water, steps and sleep, a monthly budget with savings jars and bills, birthdays, chores and plants, a bookshelf, a mood journal, and a five minute daily English spelling and writing practice. Colourful cards in light and dark, synced between laptop and phone, with Google Calendar events and daily AI news.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">
<style>'''+css+'</style>'
html=re.sub(r'<link rel="stylesheet" href="styles.css" id="css">\n<script>.*?</script>\n',lambda m:head+'\n',html,flags=re.S)
html=html.replace('<title>My Day</title>','<title>My Day Tracker</title>')
html=html.replace('<button class="mbtn" data-a="menu"','<span class="sdot busy" id="sync" role="status" title="Loading…" aria-label="Loading…"></span><button class="mbtn" data-a="menu"',1)
html=html.replace('<script src="native.js"></script>\n<script src="art.js"></script>\n<script src="planner.js"></script>\n<script src="english-words.js"></script>\n<script src="english.js"></script>\n<script src="app.js"></script>',''.join('<script>\n'+x+'\n</script>\n' for x in (ext,art,planner,words,english,app)))
html=html.replace('"icon.svg"','"data:image/svg+xml;base64,'+base64.b64encode((R/'www/icon.svg').read_bytes()).decode()+'"')
assert 'icon.svg' not in html and '<script src=' not in html and 'href="styles.css' not in html
(R/'claude/index.html').write_text(html);print(len(html))
