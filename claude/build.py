# Builds the single-file Claude artifact from the app's www/ code: python3 claude/build.py
import re,pathlib
R=pathlib.Path(__file__).resolve().parent.parent
html=(R/'www/index.html').read_text();css=(R/'www/styles.css').read_text();app=(R/'www/app.js').read_text();ext=(R/'claude/ext.js').read_text()
css=re.sub(r'@font-face\{[^}]*\}\n?','',css)
css+='''
/* Claude web version extras */
.sdot{width:10px;height:10px;border-radius:50%;flex:none;margin:0 4px;background:#e0b252;box-shadow:0 0 0 4px color-mix(in srgb,#e0b252 22%,transparent);transition:background .3s,box-shadow .3s}
.sdot.ok{background:#5fbf98;box-shadow:0 0 0 4px color-mix(in srgb,#5fbf98 22%,transparent)}.sdot.loc{background:#d0566b;box-shadow:0 0 0 4px color-mix(in srgb,#d0566b 22%,transparent)}
.sdot.busy{animation:sp 1.2s ease-in-out infinite}@keyframes sp{50%{opacity:.4}}
.gst{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:12px 0 0;font-size:12.5px;color:var(--mute)}.gst .gdot{width:7px;height:7px;margin:0 2px 0 0;background:#5fbf98}
.gdot{width:10px;height:10px;border-radius:50%;background:var(--c4);flex:none;margin:0 9px}
'''
head='''<meta name="claude:search" content="A simple personal daily planner and habit tracker: a repeating schedule with now and next markers and a focus timer, a to-do list with natural-language quick add and repeating tasks, habits with streaks, rest days, strength scores, a 12-week heatmap and a full report per habit, a daily mood and wins check-in, weekly and monthly insights, and notes. Shows Google Calendar events, sends reminders through Google Calendar, backs up to Google Drive daily, and syncs between laptop and phone.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Urbanist:wght@500;600;700;800&display=swap" rel="stylesheet">
<style>'''+css+'</style>'
html=re.sub(r'<link rel="stylesheet" href="styles.css" id="css">\n<script>.*?</script>\n',lambda m:head+'\n',html,flags=re.S)
html=html.replace('<title>My Day</title>','<title>My Day Tracker</title>')
html=html.replace('<button class="mbtn" data-a="menu"','<span class="sdot busy" id="sync" role="status" title="Loading…" aria-label="Loading…"></span><button class="mbtn" data-a="menu"',1)
html=html.replace('<script src="native.js"></script>\n<script src="app.js"></script>','<script>\n'+ext+'\n</script>\n<script>\n'+app+'\n</script>')
assert 'native.js' not in html and 'styles.css' not in html
(R/'claude/index.html').write_text(html);print(len(html))
