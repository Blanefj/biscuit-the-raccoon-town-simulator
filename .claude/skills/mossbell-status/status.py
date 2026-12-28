"""How the laptop, GitHub and Biscuit are doing. It only looks: nothing here changes anything, and it never reads the keys."""
import json, re, shutil, subprocess, tempfile, time, urllib.request
from pathlib import Path

HOME = Path.home() / 'mossbell'
REPO = 'https://github.com/Blanefj/biscuit-the-raccoon-town-simulator.git'
now = time.time()


def run(*a, limit=60):
    return subprocess.run(a, capture_output=True, text=True, timeout=limit, check=True).stdout


def ago(t):
    m = max(0, (now - t) / 60)
    return f'{m:.0f} min ago' if m < 90 else f'{m / 60:.1f} hours ago'


def part(title, f):
    print(f'\n{title}')
    try:
        f()
    except Exception as e:
        print(f'! couldn’t be read: {type(e).__name__}: {str(e)[:150]}')


def laptop():
    bat = next(Path('/sys/class/power_supply').glob('BAT*'))
    read = lambda n: (bat / n).read_text().strip()
    charge, status = int(read('capacity')), read('status')
    line = f'battery {charge}%, {status.lower()}'
    if status == 'Discharging':
        try:
            watts = int(read('power_now')) / 1e6
            if watts > 0.5: line += f', using {watts:.0f} W, about {int(read("energy_now")) / 1e6 / watts:.1f} hours to empty at this rate (it goes to sleep before that)'
        except (OSError, ValueError):
            pass
        line = '! ON BATTERY: ' + line
    print(line)
    print(f'up since {run("uptime", "-s").strip()}')
    naps = re.findall(r'^(\S+) .*PM: suspend (entry|exit)', run('journalctl', '_TRANSPORT=kernel', '--since', '-24h', '--no-pager', '-o', 'short-iso'), re.M)
    print('asleep in the last day: ' + (', '.join(f'{"slept" if w == "entry" else "woke"} {t[5:16].replace("T", " ")}' for t, w in naps[-6:]) or 'no'))
    mem = dict(re.findall(r'^(\w+):\s+(\d+)', Path('/proc/meminfo').read_text(), re.M))
    disk = shutil.disk_usage(Path.home())
    print(f'memory {int(mem["MemAvailable"]) / 1e6:.0f} of {int(mem["MemTotal"]) / 1e6:.0f} GB available, disk {disk.free / 1e9:.0f} GB free')


def services():
    for name in ('biscuit', 'biscuit-mind'):
        s = dict(l.split('=', 1) for l in run('systemctl', '--user', 'show', name, '-p', 'ActiveState,NRestarts,ActiveEnterTimestamp').splitlines() if '=' in l)
        print(f'{"" if s["ActiveState"] == "active" else "! "}{name}: {s["ActiveState"]} since {s["ActiveEnterTimestamp"]}, restarted itself {s["NRestarts"]} times')
    try:
        with urllib.request.urlopen('http://127.0.0.1:8080/health', timeout=10) as r:
            print(f'his mind answers: {r.status == 200}')
    except OSError as e:
        print(f'! his mind isn’t answering: {e}')
    log = [l.split(': ', 1)[-1] for l in run('journalctl', '--user', '-u', 'biscuit', '--since', '-3h', '--no-pager', '-o', 'short-iso').splitlines()]
    count = lambda s: sum(s in l for l in log)
    print(f'last 3 hours: {count("his mind made")} rounds of thinking, {count("stopped early")} stopped early, {count("having a rest")} rests on battery, {count("reach GitHub")} times GitHub couldn’t be reached, Gemini turned him away {count("(429)")} times')
    for l in log[-3:]: print(f'  {l[:170]}')


def code():
    live = (HOME / 'built').read_text().strip()
    heads = dict(reversed(l.split('\t')) for l in run('git', 'ls-remote', REPO, 'refs/heads/*').splitlines())
    main = heads['refs/heads/main']
    print(f'laptop runs {live[:7]}, main is {main[:7]}' + ('' if live == main else ' (the laptop picks it up at its next round)'))
    here = HOME / 'code/server/run.sh'
    if here.read_text() != (HOME / 'run.sh').read_text(): print('! ~/mossbell/run.sh differs from server/run.sh in the code the laptop has. It has to be copied by hand.')
    dirty = run('git', 'status', '--porcelain').splitlines()
    if dirty: print(f'not committed here: {", ".join(l[3:] for l in dirty[:8])}')


def biscuit(d):
    run('git', 'clone', '-q', '--depth', '150', '--single-branch', '--branch', 'life', REPO, d, limit=120)
    log = [l.split(' ', 2) for l in run('git', '-C', d, 'log', '--format=%ct %an %s').splitlines()]
    who = lambda a: 'the laptop' if a == 'mossbell-home' else 'GitHub'
    t, name, _ = log[0]
    print(f'{"! " if now - int(t) > 3600 else ""}last saved {ago(int(t))} by {who(name)}')
    recent = [who(a) for c, a, _ in log if now - int(c) < 86400]
    print(f'of the last {len(recent)} saves: laptop {recent.count("the laptop")}, GitHub {recent.count("GitHub")}')
    f = json.loads((Path(d) / 'life.json').read_text())
    s = f['state']; g = s['growth']; c = s.get('calling') or {}
    # The save is a little behind or ahead of the clock, so this says which moment it is.
    print(f'saved at day {int(s["hours"] // 24) + 1}, {int(s["hours"] % 24)}:{int(s["hours"] % 1 * 60):02d} town time')
    last = max((x['n'] for x in f['gifts'] if x['kind'] == 'choice'), default=0)
    left = (f['start'] / 1000 + last * 0.05 - now) / 60
    print(f'{"! " if left < 10 else ""}choices in hand: {max(0, left):.0f} minutes')
    print(f'mood {s["body"]["mood"]}, spirits {s["spirits"]:.2f} of 1, thinking “{s["thought"]["text"]}”')
    low = [k for k, v in s['needs'].items() if v < 0.25]
    if low: print(f'running low on: {", ".join(low)}')
    gone = (s.get('lost') or {}).get('who')
    print('friends: ' + ', '.join(f'{k.title()} {v * 100:.0f}%' for k, v in s['friends'].items() if k != gone))
    for k, r in g['heart']['rifts'].items(): print(f'! he and {k.title()} have fallen out, about {r["about"]}')
    w = g['wishes']['open']
    print(f'open wish: “{w["said"]}”' if w else 'no open wish')
    for m in (g.get('story') or {}).get('on', []): print(f'on his mind: {m["about"]}' + (f' “{m["said"][-1]["text"]}”' if m['said'] else ''))
    r = g.get('riddles') or {}
    if r.get('found'): print(f'riddles: {r.get("made", "?")} made')
    if s['diary']:
        p = s['diary'][-1]
        print(f'latest page, day {p["day"]}, {p["mood"]}: “{" ".join(p["text"])[:300]}”')
    if c:
        taken = [t['who'].title() for t in c['taken']]
        how = '! the market is flooded for good' if c['drowned'] is not None else f'solved, looked after {c["kept"]} nights, missed {c["missed"]}' if c['solved'] is not None else 'not solved'
        print(f'the well: {c["wake"] * 100:.0f}% awake, {how}' + (f'. ! Taken: {", ".join(taken)}' if taken else ', nobody missing'))


print(time.strftime('It is %A %d %B, %H:%M'))
part('LAPTOP', laptop)
part('SERVICES', services)
part('CODE', code)
with tempfile.TemporaryDirectory() as d:
    part('BISCUIT', lambda: biscuit(d))
